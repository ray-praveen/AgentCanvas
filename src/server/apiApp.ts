import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createClerkClient, verifyToken } from '@clerk/backend';
import { GoogleGenAI, Type } from '@google/genai';
import QRCode from 'qrcode';
import Razorpay from 'razorpay';
import type {
  BillingCycle,
  BillingStatusResponse,
  PaymentMethodType,
  PaymentTransaction,
  PlanId,
  SubscriptionPlan,
} from '../types/workspace';

function isConfiguredSecret(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return Boolean(trimmed) && !/YOUR_|PLACEHOLDER|EXAMPLE/i.test(trimmed);
}

const DISPOSABLE_OR_FAKE_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'fake.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
]);

function isRealEmailAddress(rawEmail: string): boolean {
  const email = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return false;
  const domain = email.split('@')[1] ?? '';
  if (!domain || DISPOSABLE_OR_FAKE_DOMAINS.has(domain)) return false;
  if (domain.endsWith('.test') || domain.endsWith('.invalid') || domain.endsWith('.local')) {
    return false;
  }
  return true;
}

const SUBSCRIPTION_PLANS_BASE: Omit<SubscriptionPlan, 'features'>[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Essential workspace for local coding & exploration',
    monthlyInr: 0,
    annualInr: 0,
  },
  {
    id: 'pro',
    name: 'Pro Builder',
    tagline: 'Full-speed agentic workflows, cloud sandbox & priority models',
    monthlyInr: 1499,
    annualInr: 14990,
    badge: 'Most Popular',
  },
  {
    id: 'team',
    name: 'Team Scale',
    tagline: 'Shared org workspaces, SSO, and audit logs for engineering teams',
    monthlyInr: 4999,
    annualInr: 49990,
    badge: '10 Seats Included',
  },
];

function getPlans(geminiModel: string): SubscriptionPlan[] {
  return [
    {
      ...SUBSCRIPTION_PLANS_BASE[0],
      features: [
        'Local runtime & repository context',
        'Up to 50 AI agent turns / month',
        '3 active scheduled automations',
        'Community skills & public MCP library',
      ],
    },
    {
      ...SUBSCRIPTION_PLANS_BASE[1],
      features: [
        'Unlimited conversations & multi-file patches',
        `Priority ${geminiModel} + Pro Gemini routing`,
        '25 scheduled & webhook automations',
        'Cloud Sandbox runtime & custom MCP servers',
      ],
    },
    {
      ...SUBSCRIPTION_PLANS_BASE[2],
      features: [
        '10 team seats with Clerk Organizations SSO',
        'Unlimited automations & Slack/GitHub copilot',
        'Custom private MCP bridges & webhook alerts',
        'Priority support & compliance audit trail',
      ],
    },
  ];
}

interface StoredUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
}

interface PendingOrder {
  orderId: string;
  userId: string;
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
  paymentMethod: PaymentMethodType;
  amountInr: number;
  amountPaise: number;
  captured: boolean;
  createdAt: string;
}

interface UserBillingRecord {
  currentPlanId: PlanId;
  billingCycle: BillingCycle;
  transactions: PaymentTransaction[];
}

interface PersistedState {
  users: Record<string, StoredUser>;
  billing: Record<string, UserBillingRecord>;
}

const STORE_FILE = path.join(os.tmpdir(), 'canvixai-runtime-store.json');
const usersStore = new Map<string, StoredUser>();
const billingStore = new Map<string, UserBillingRecord>();
const pendingOrders = new Map<string, PendingOrder>();

function loadPersistedStore() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (parsed.users) {
      for (const [k, v] of Object.entries(parsed.users)) {
        usersStore.set(k, v);
      }
    }
    if (parsed.billing) {
      for (const [k, v] of Object.entries(parsed.billing)) {
        billingStore.set(k, v);
      }
    }
  } catch {
    // Ignore read errors on serverless cold start
  }
}

function savePersistedStore() {
  try {
    const payload: PersistedState = {
      users: Object.fromEntries(usersStore.entries()),
      billing: Object.fromEntries(billingStore.entries()),
    };
    fs.writeFileSync(STORE_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // Ignore write errors in read-only environments
  }
}

loadPersistedStore();

function getUserBilling(userId: string): UserBillingRecord {
  let record = billingStore.get(userId);
  if (!record) {
    record = {
      currentPlanId: 'starter',
      billingCycle: 'monthly',
      transactions: [],
    };
    billingStore.set(userId, record);
    savePersistedStore();
  }
  return record;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function getSessionSecret(): string {
  return (
    process.env.SESSION_SECRET?.trim() ||
    process.env.CLERK_SECRET_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    'canvixai-session-fallback-secret'
  );
}

function signSessionToken(user: AuthenticatedUser): string {
  const payload = {
    sub: user.userId,
    email: user.email,
    name: user.name,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `canvix_v1.${encoded}.${sig}`;
}

function verifySessionToken(token: string): AuthenticatedUser | null {
  if (!token.startsWith('canvix_v1.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      email?: string;
      name?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.email || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return {
      userId: decoded.sub,
      email: decoded.email,
      name: decoded.name || decoded.email,
    };
  } catch {
    return null;
  }
}

function formatMethodLabel(method: PaymentMethodType, detail: string): string {
  switch (method) {
    case 'qr':
      return detail ? `UPI QR · ${detail}` : 'UPI QR Scan & Pay';
    case 'upi':
      return detail ? `UPI · ${detail}` : 'UPI ID';
    case 'card':
      return detail ? `Card ·••• ${detail}` : 'Credit / Debit Card';
    case 'atm':
      return detail ? `ATM / Debit ·••• ${detail}` : 'ATM Debit Card';
    case 'netbanking':
      return detail ? `Netbanking · ${detail}` : 'Netbanking';
  }
}

const CHAT_SYSTEM_INSTRUCTION = `You are CanvixAI Companion, a senior principal software engineer and AI companion inside the CanvixAI coding & automation workspace.
Given a user prompt, workspace name, agent profile, and enabled skills:
- Provide a clear, authoritative, professional engineering response tailored to the question.
- Keep inline file names wrapped in backticks (e.g. \`jwt.ts\`, \`refresh.ts\`).
- Provide 2-3 concise, high-value follow-up suggestions in the \`suggestions\` array for the AI Companion UI.
- Set requiresConfirmation=true only when the next step edits repository source files or runs mutations.`;

const chatResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short 3-5 word conversation title if starting a new chat.',
    },
    thinking: {
      type: Type.STRING,
      description: 'Brief 1-2 sentence reasoning trace.',
    },
    statusText: {
      type: Type.STRING,
      description: 'Short status line describing analysis step.',
    },
    content: {
      type: Type.STRING,
      description: 'Clear, professional engineering answer with backtick-wrapped code/files.',
    },
    suggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2-3 actionable follow-up suggestions for the AI Companion.',
    },
    requiresConfirmation: {
      type: Type.BOOLEAN,
      description: 'True if awaiting user Continue/Cancel approval before applying edits.',
    },
    nextStepSummary: {
      type: Type.STRING,
      description: 'Summary shown if the user clicks Continue.',
    },
    actions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          target: { type: Type.STRING },
          status: { type: Type.STRING },
          output: { type: Type.STRING },
        },
        required: ['name', 'target', 'status', 'output'],
      },
    },
  },
  required: [
    'title',
    'thinking',
    'statusText',
    'content',
    'suggestions',
    'requiresConfirmation',
    'actions',
  ],
};

function resolveCandidateModels(defaultModel: string, requestedModel?: string): string[] {
  const aliasMap: Record<string, string> = {
    'Fast iteration': 'gemini-3.5-flash-lite',
    'Deep reasoning': 'gemini-3.1-pro-preview',
  };
  const mapped = requestedModel ? aliasMap[requestedModel] ?? requestedModel : defaultModel;
  const candidates = [
    mapped,
    defaultModel,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

export function createApiApp(): express.Express {
  const app = express();

  const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY?.trim() ?? '';
  const CLERK_CONFIGURED =
    isConfiguredSecret(CLERK_SECRET_KEY) && /^sk_(test|live)_/.test(CLERK_SECRET_KEY);
  const clerkClient = CLERK_CONFIGURED
    ? createClerkClient({ secretKey: CLERK_SECRET_KEY })
    : null;

  const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID?.trim() ?? '';
  const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
  const RAZORPAY_LIVE =
    isConfiguredSecret(RAZORPAY_KEY_ID) &&
    isConfiguredSecret(RAZORPAY_KEY_SECRET) &&
    /^rzp_(test|live)_/.test(RAZORPAY_KEY_ID);
  const MERCHANT_UPI_VPA = process.env.MERCHANT_UPI_VPA?.trim() ?? '';

  const razorpayClient = RAZORPAY_LIVE
    ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
    : null;

  const plans = getPlans(GEMINI_MODEL);

  function buildBillingResponse(user: AuthenticatedUser): BillingStatusResponse {
    const record = getUserBilling(user.userId);
    return {
      currentPlanId: record.currentPlanId,
      billingCycle: record.billingCycle,
      razorpayConfigured: RAZORPAY_LIVE,
      razorpayKeyId: RAZORPAY_LIVE ? RAZORPAY_KEY_ID : '',
      userEmail: user.email,
      userName: user.name,
      transactions: record.transactions,
      plans,
    };
  }

  async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!bearerToken) {
      res.status(401).json({ error: 'Authentication required. Please login first.' });
      return;
    }

    // 1. Verify Clerk JWT if token is a Clerk JWT and Clerk secret key is configured
    if (!bearerToken.startsWith('canvix_v1.')) {
      if (!CLERK_CONFIGURED || !clerkClient) {
        res.status(401).json({ error: 'Clerk secret key is not configured on the server.' });
        return;
      }
      try {
        const payload = await verifyToken(bearerToken, { secretKey: CLERK_SECRET_KEY });
        const clerkUser = await clerkClient.users.getUser(payload.sub);

        if (clerkUser.banned || clerkUser.locked) {
          res.status(403).json({ error: 'This user account is suspended or locked.' });
          return;
        }

        const verifiedEmail = clerkUser.emailAddresses.find(
          (e) => e.verification?.status === 'verified',
        )?.emailAddress;
        const hasVerifiedOAuth = clerkUser.externalAccounts.some(
          (ext) => ext.verification?.status === 'verified',
        );

        if (!verifiedEmail && !hasVerifiedOAuth) {
          res.status(403).json({
            error: 'Only users with a verified Google, Apple, or email address are allowed.',
          });
          return;
        }

        const fullName =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() ||
          verifiedEmail ||
          'Verified User';

        req.authUser = {
          userId: clerkUser.id,
          email: verifiedEmail || clerkUser.emailAddresses[0]?.emailAddress || '',
          name: fullName,
        };
        next();
        return;
      } catch {
        res.status(401).json({ error: 'Invalid or expired Clerk session token.' });
        return;
      }
    }

    // 2. Verify signed CanvixAI session token (issued by /api/auth/signup or /api/auth/login)
    const verified = verifySessionToken(bearerToken);
    if (!verified) {
      res.status(401).json({ error: 'Session expired or invalid. Please login again.' });
      return;
    }

    req.authUser = verified;
    next();
  }

  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isConfiguredSecret(process.env.GEMINI_API_KEY),
      geminiModel: GEMINI_MODEL,
      clerkConfigured: CLERK_CONFIGURED,
      razorpayConfigured: RAZORPAY_LIVE,
      appUrl: process.env.APP_URL || 'http://localhost:3000',
    });
  });

  // Real server-side Sign Up API
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const { fullName, email, password } = (req.body ?? {}) as {
      fullName?: string;
      email?: string;
      password?: string;
    };

    const cleanName = (fullName ?? '').trim();
    const cleanEmail = (email ?? '').trim().toLowerCase();
    const rawPassword = password ?? '';

    if (cleanName.length < 2 || !/[a-zA-Z]/.test(cleanName)) {
      res.status(400).json({ error: 'Enter your real full name (at least 2 characters).' });
      return;
    }
    if (!isRealEmailAddress(cleanEmail)) {
      res.status(400).json({
        error: 'Enter a valid real email address (disposable or test domains are blocked).',
      });
      return;
    }
    if (rawPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }

    if (usersStore.has(cleanEmail)) {
      res.status(409).json({
        error: 'An account with this email already exists. Please use Login instead.',
      });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(rawPassword, salt);
    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;

    const newUser: StoredUser = {
      id: userId,
      name: cleanName,
      email: cleanEmail,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    };

    usersStore.set(cleanEmail, newUser);
    savePersistedStore();

    const authUser: AuthenticatedUser = {
      userId: newUser.id,
      email: newUser.email,
      name: newUser.name,
    };
    const token = signSessionToken(authUser);

    res.status(201).json({
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
      },
    });
  });

  // Real server-side Login API
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { email, password } = (req.body ?? {}) as {
      email?: string;
      password?: string;
    };

    const cleanEmail = (email ?? '').trim().toLowerCase();
    const rawPassword = password ?? '';

    if (!isRealEmailAddress(cleanEmail)) {
      res.status(400).json({
        error: 'Enter a valid real email address (disposable or test domains are blocked).',
      });
      return;
    }
    if (!rawPassword) {
      res.status(400).json({ error: 'Password is required.' });
      return;
    }

    const existing = usersStore.get(cleanEmail);
    if (!existing) {
      res.status(401).json({
        error: 'No account found for this email. Click Get Started to create your account first.',
      });
      return;
    }

    const candidateHash = hashPassword(rawPassword, existing.salt);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(existing.passwordHash, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    const authUser: AuthenticatedUser = {
      userId: existing.id,
      email: existing.email,
      name: existing.name,
    };
    const token = signSessionToken(authUser);

    res.json({
      token,
      user: {
        id: existing.id,
        name: existing.name,
        email: existing.email,
      },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const u = req.authUser!;
    res.json({
      user: {
        id: u.userId,
        name: u.name,
        email: u.email,
      },
    });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { prompt, workspace, enabledSkills, profile, model } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || !isConfiguredSecret(apiKey)) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured in environment.' });
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
    const contextText = [
      `User: ${req.authUser?.name || 'Developer'}`,
      `Workspace: ${typeof workspace === 'string' ? workspace : 'acme/frontend-app'}`,
      `Agent Profile: ${typeof profile === 'string' ? profile : 'Fast iteration'}`,
      Array.isArray(enabledSkills) && enabledSkills.length
        ? `Active Skills: ${enabledSkills.join(', ')}`
        : '',
      `User Request: ${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n');

    const candidateModels = resolveCandidateModels(
      GEMINI_MODEL,
      typeof model === 'string' ? model : undefined,
    );

    let lastErrorMessage = 'Failed to reach Gemini API.';
    for (const candidate of candidateModels) {
      try {
        const result = await ai.models.generateContent({
          model: candidate,
          contents: contextText,
          config: {
            systemInstruction: CHAT_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: chatResponseSchema,
          },
        });

        const raw = (result.text ?? '').trim();
        if (!raw) {
          lastErrorMessage = `Model ${candidate} returned an empty response.`;
          continue;
        }

        const parsed = JSON.parse(raw) as Record<string, unknown>;
        res.json({
          ...parsed,
          modelUsed: candidate,
        });
        return;
      } catch (err: unknown) {
        lastErrorMessage = err instanceof Error ? err.message : 'Gemini request error.';
        const retryable =
          lastErrorMessage.includes('503') ||
          lastErrorMessage.includes('404') ||
          lastErrorMessage.includes('UNAVAILABLE') ||
          lastErrorMessage.includes('NOT_FOUND');
        if (!retryable) {
          const status =
            lastErrorMessage.includes('429') ||
            lastErrorMessage.includes('RESOURCE_EXHAUSTED')
              ? 429
              : 500;
          res.status(status).json({ error: lastErrorMessage });
          return;
        }
      }
    }

    res.status(502).json({ error: lastErrorMessage });
  });

  app.get('/api/billing/status', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(buildBillingResponse(req.authUser!));
  });

  app.post('/api/payments/create-order', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { planId, billingCycle, paymentMethod } = (req.body ?? {}) as {
      planId?: PlanId;
      billingCycle?: BillingCycle;
      paymentMethod?: PaymentMethodType;
    };

    const plan = plans.find((p) => p.id === planId);
    if (!plan) {
      res.status(400).json({ error: 'Invalid subscription plan selected.' });
      return;
    }

    const cycle: BillingCycle = billingCycle === 'annual' ? 'annual' : 'monthly';
    const method: PaymentMethodType =
      paymentMethod === 'qr' ||
      paymentMethod === 'upi' ||
      paymentMethod === 'card' ||
      paymentMethod === 'atm' ||
      paymentMethod === 'netbanking'
        ? paymentMethod
        : 'qr';

    const amountInr = cycle === 'annual' ? plan.annualInr : plan.monthlyInr;
    if (amountInr === 0) {
      const record = getUserBilling(user.userId);
      record.currentPlanId = plan.id;
      record.billingCycle = cycle;
      savePersistedStore();
      res.json({
        freeActivation: true,
        billing: buildBillingResponse(user),
      });
      return;
    }

    if (!razorpayClient) {
      res.status(503).json({
        error:
          'Live Razorpay keys (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are required to process real payments.',
      });
      return;
    }

    const amountPaise = amountInr * 100;
    const receipt = `rcpt_${Date.now().toString(36)}`;

    try {
      const created = await razorpayClient.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: {
          planId: plan.id,
          billingCycle: cycle,
          paymentMethod: method,
          userId: user.userId,
          userEmail: user.email,
        },
      });

      const orderId = created.id;
      let upiUri: string | null = null;
      let qrDataUrl: string | null = null;

      if (isConfiguredSecret(MERCHANT_UPI_VPA)) {
        upiUri = `upi://pay?pa=${encodeURIComponent(MERCHANT_UPI_VPA)}&pn=${encodeURIComponent(
          'CanvixAI',
        )}&tr=${orderId}&tn=${encodeURIComponent(
          `CanvixAI ${plan.name} (${cycle})`,
        )}&am=${amountInr}.00&cu=INR`;

        qrDataUrl = await QRCode.toDataURL(upiUri, {
          width: 240,
          margin: 1,
          color: { dark: '#111113', light: '#FFFFFF' },
        });
      }

      pendingOrders.set(orderId, {
        orderId,
        userId: user.userId,
        planId: plan.id,
        planName: plan.name,
        billingCycle: cycle,
        paymentMethod: method,
        amountInr,
        amountPaise,
        captured: false,
        createdAt: new Date().toISOString(),
      });

      res.json({
        freeActivation: false,
        orderId,
        amountInr,
        amountPaise,
        currency: 'INR',
        planId: plan.id,
        planName: plan.name,
        billingCycle: cycle,
        paymentMethod: method,
        razorpayKeyId: RAZORPAY_KEY_ID,
        upiUri,
        qrDataUrl,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to create Razorpay order.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/payments/verify', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    if (!razorpayClient) {
      res.status(503).json({
        error: 'Live Razorpay keys are required to verify payments.',
      });
      return;
    }

    const { orderId, paymentId, signature, paymentMethod, methodDetail } = (req.body ?? {}) as {
      orderId?: string;
      paymentId?: string;
      signature?: string;
      paymentMethod?: PaymentMethodType;
      methodDetail?: string;
    };

    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ error: 'orderId, paymentId, and signature are required.' });
      return;
    }

    const order = pendingOrders.get(orderId);
    if (!order || order.userId !== user.userId) {
      res.status(404).json({ error: 'Pending payment order not found for this user.' });
      return;
    }

    if (order.captured) {
      res.status(409).json({ error: 'Order already verified and captured.' });
      return;
    }

    const expectedSignature = crypto
      .createHmac('sha256', RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Razorpay HMAC signature verification failed.' });
      return;
    }

    try {
      const payment = await razorpayClient.payments.fetch(paymentId);
      if (
        payment.order_id !== orderId ||
        Number(payment.amount) !== order.amountPaise ||
        (payment.status !== 'captured' && payment.status !== 'authorized')
      ) {
        res.status(400).json({ error: 'Razorpay payment status or amount mismatch.' });
        return;
      }

      order.captured = true;
      const finalMethod = paymentMethod ?? order.paymentMethod;
      const finalDetail =
        methodDetail ||
        (typeof payment.vpa === 'string' ? payment.vpa : '') ||
        (typeof payment.bank === 'string' ? payment.bank : '');

      const record = getUserBilling(user.userId);
      record.currentPlanId = order.planId;
      record.billingCycle = order.billingCycle;

      const transaction: PaymentTransaction = {
        id: `txn-${Date.now()}`,
        orderId,
        paymentId,
        planId: order.planId,
        planName: order.planName,
        billingCycle: order.billingCycle,
        amountInr: order.amountInr,
        method: finalMethod,
        methodLabel: formatMethodLabel(finalMethod, finalDetail),
        status: 'Captured',
        createdAt: new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }),
        receiptNumber: `INV-${Math.floor(100000 + Math.random() * 900000)}`,
      };

      record.transactions = [transaction, ...record.transactions];
      savePersistedStore();

      res.json({
        verified: true,
        transaction,
        billing: buildBillingResponse(user),
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to verify payment with Razorpay API.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/payments/webhook', (req: Request, res: Response) => {
    const signature = req.headers['x-razorpay-signature'];
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
    if (!isConfiguredSecret(webhookSecret) || typeof signature !== 'string') {
      res.status(400).json({ error: 'Webhook secret or signature missing.' });
      return;
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
    const expected = crypto
      .createHmac('sha256', webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
      return;
    }

    res.json({ received: true });
  });

  return app;
}

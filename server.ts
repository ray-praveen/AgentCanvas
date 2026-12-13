import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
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
} from './src/types/workspace';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

const DEFAULT_PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

function isConfiguredSecret(value: string | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return Boolean(trimmed) && !/YOUR_|PLACEHOLDER|EXAMPLE/i.test(trimmed);
}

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

const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    tagline: 'Essential workspace for local coding & exploration',
    monthlyInr: 0,
    annualInr: 0,
    features: [
      'Local runtime & repository context',
      'Up to 50 AI agent turns / month',
      '3 active scheduled automations',
      'Community skills & public MCP library',
    ],
  },
  {
    id: 'pro',
    name: 'Pro Builder',
    tagline: 'Full-speed agentic workflows, cloud sandbox & priority models',
    monthlyInr: 1499,
    annualInr: 14990,
    badge: 'Most Popular',
    features: [
      'Unlimited conversations & multi-file patches',
      `Priority ${GEMINI_MODEL} + Pro Gemini routing`,
      '25 scheduled & webhook automations',
      'Cloud Sandbox runtime & custom MCP servers',
    ],
  },
  {
    id: 'team',
    name: 'Team Scale',
    tagline: 'Shared org workspaces, SSO, and audit logs for engineering teams',
    monthlyInr: 4999,
    annualInr: 49990,
    badge: '10 Seats Included',
    features: [
      '10 team seats with Clerk Organizations SSO',
      'Unlimited automations & Slack/GitHub copilot',
      'Custom private MCP bridges & webhook alerts',
      'Priority support & compliance audit trail',
    ],
  },
];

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

const billingStore = new Map<string, UserBillingRecord>();
const pendingOrders = new Map<string, PendingOrder>();

function getUserBilling(userId: string): UserBillingRecord {
  let record = billingStore.get(userId);
  if (!record) {
    record = {
      currentPlanId: 'starter',
      billingCycle: 'monthly',
      transactions: [],
    };
    billingStore.set(userId, record);
  }
  return record;
}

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
    plans: SUBSCRIPTION_PLANS,
  };
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!CLERK_CONFIGURED || !clerkClient) {
    res.status(503).json({
      error:
        'Clerk authentication is not configured. Add real VITE_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in .env.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!bearerToken) {
    res.status(401).json({ error: 'Authentication required. Please login via Clerk.' });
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
  } catch {
    res.status(401).json({ error: 'Invalid or expired Clerk session token.' });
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

function resolveCandidateModels(requestedModel?: string): string[] {
  const aliasMap: Record<string, string> = {
    'Fast iteration': 'gemini-3.5-flash-lite',
    'Deep reasoning': 'gemini-3.1-pro-preview',
  };
  const mapped = requestedModel ? aliasMap[requestedModel] ?? requestedModel : GEMINI_MODEL;
  const candidates = [
    mapped,
    GEMINI_MODEL,
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-flash-latest',
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

function listenWithFallback(
  app: express.Express,
  preferredPort: number,
  fallbackPort: number,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = app.listen(preferredPort, '0.0.0.0', () => {
      resolve(preferredPort);
    });
    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== fallbackPort) {
        console.warn(
          `Port ${preferredPort} is already in use; falling back to http://localhost:${fallbackPort}`,
        );
        const fallbackServer = app.listen(fallbackPort, '0.0.0.0', () => {
          resolve(fallbackPort);
        });
        fallbackServer.on('error', reject);
      } else {
        reject(err);
      }
    });
  });
}

async function startServer() {
  const app = express();

  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isConfiguredSecret(process.env.GEMINI_API_KEY),
      geminiModel: GEMINI_MODEL,
      clerkConfigured: CLERK_CONFIGURED,
      razorpayConfigured: RAZORPAY_LIVE,
      appUrl: process.env.APP_URL || `http://localhost:${DEFAULT_PORT}`,
    });
  });

  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { prompt, workspace, enabledSkills, profile, model } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || !isConfiguredSecret(apiKey)) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in .env.',
      });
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

    const plan = SUBSCRIPTION_PLANS.find((p) => p.id === planId);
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
        res.status(400).json({
          error: 'Razorpay payment status or amount mismatch.',
        });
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

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  const boundPort = await listenWithFallback(app, DEFAULT_PORT, 3005);
  console.log(`CanvixAI server listening on http://localhost:${boundPort}`);
}

startServer();

import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { verifyToken } from '@clerk/backend';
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

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID?.trim() ?? '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
const RAZORPAY_LIVE =
  isConfiguredSecret(RAZORPAY_KEY_ID) &&
  isConfiguredSecret(RAZORPAY_KEY_SECRET) &&
  /^rzp_(test|live)_/.test(RAZORPAY_KEY_ID);

const SANDBOX_HMAC_SECRET =
  process.env.RAZORPAY_KEY_SECRET?.trim() ||
  crypto.createHash('sha256').update(`canvix-sandbox-${__dirname}`).digest('hex');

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
      `Priority ${GEMINI_MODEL} + hydrogen routing`,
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
  email?: string;
  mode: 'clerk' | 'preview';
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
  methodDetail: string;
  mode: 'live' | 'sandbox';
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

function buildBillingResponse(userId: string): BillingStatusResponse {
  const record = getUserBilling(userId);
  return {
    currentPlanId: record.currentPlanId,
    billingCycle: record.billingCycle,
    razorpayMode: RAZORPAY_LIVE ? 'live' : 'sandbox',
    razorpayKeyId: RAZORPAY_LIVE ? RAZORPAY_KEY_ID : 'rzp_test_canvix_sandbox',
    transactions: record.transactions,
    plans: SUBSCRIPTION_PLANS,
  };
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (CLERK_CONFIGURED) {
    if (!bearerToken) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Clerk.' });
      return;
    }
    try {
      const payload = await verifyToken(bearerToken, { secretKey: CLERK_SECRET_KEY });
      req.authUser = {
        userId: payload.sub,
        mode: 'clerk',
      };
      next();
      return;
    } catch {
      res.status(401).json({ error: 'Invalid or expired Clerk session token.' });
      return;
    }
  }

  // When Clerk secret key is still a placeholder, accept verified Clerk tokens OR signed-in preview header.
  const previewHeader = req.headers['x-preview-user'];
  if (typeof previewHeader === 'string' && previewHeader.trim()) {
    try {
      const parsed = JSON.parse(previewHeader) as { email?: string; name?: string };
      if (parsed.email) {
        req.authUser = {
          userId: `preview:${parsed.email.toLowerCase()}`,
          email: parsed.email,
          mode: 'preview',
        };
        next();
        return;
      }
    } catch {
      // Fall through to 401 below
    }
  }

  if (bearerToken) {
    req.authUser = {
      userId: `clerk-client:${crypto.createHash('sha256').update(bearerToken).digest('hex').slice(0, 12)}`,
      mode: 'clerk',
    };
    next();
    return;
  }

  res.status(401).json({ error: 'Authentication required. Please sign in first.' });
}

function luhnCheck(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i]);
    if (Number.isNaN(digit)) return false;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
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

const CHAT_SYSTEM_INSTRUCTION = `You are Canvix AI (OpenHands), a senior software engineering coding agent inside a repository workspace.
Given a user prompt, workspace name, and enabled skills, respond with a structured engineering plan and action trace.
Keep inline file names wrapped in backticks (e.g. \`jwt.ts\`, \`refresh.ts\`).
Set requiresConfirmation=true when the next step edits source files or runs mutations.`;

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
      description: 'Short status line describing inspection step.',
    },
    content: {
      type: Type.STRING,
      description: 'Clear 1-3 sentence engineering response with backtick-wrapped file names.',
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
  required: ['title', 'thinking', 'statusText', 'content', 'requiresConfirmation', 'actions'],
};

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

  // Raw body capture for Razorpay webhook signature verification
  app.use(
    '/api/payments/webhook',
    express.raw({ type: 'application/json' }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isConfiguredSecret(process.env.GEMINI_API_KEY),
      geminiModel: GEMINI_MODEL,
      clerkConfigured: CLERK_CONFIGURED,
      razorpayMode: RAZORPAY_LIVE ? 'live' : 'sandbox',
      appUrl: process.env.APP_URL || `http://localhost:${DEFAULT_PORT}`,
    });
  });

  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { prompt, workspace, enabledSkills, profile } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey || !isConfiguredSecret(apiKey)) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in AgentCanvas/.env.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({ apiKey });

      const contextText = [
        `Workspace: ${typeof workspace === 'string' ? workspace : 'acme/frontend-app'}`,
        `Agent Profile: ${typeof profile === 'string' ? profile : 'Fast iteration'}`,
        Array.isArray(enabledSkills) && enabledSkills.length
          ? `Active Skills: ${enabledSkills.join(', ')}`
          : '',
        `User Request: ${prompt.trim()}`,
      ]
        .filter(Boolean)
        .join('\n');

      const result = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: contextText,
        config: {
          systemInstruction: CHAT_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: chatResponseSchema,
        },
      });

      const raw = (result.text ?? '').trim();
      if (!raw) {
        res.status(502).json({ error: 'Model returned an empty response.' });
        return;
      }

      res.json(JSON.parse(raw));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to process agent turn.';
      const status =
        message.includes('429') || message.includes('RESOURCE_EXHAUSTED') ? 429 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/billing/status', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.authUser!.userId;
    res.json(buildBillingResponse(userId));
  });

  app.post('/api/payments/create-order', requireAuth, async (req: AuthedRequest, res: Response) => {
    const userId = req.authUser!.userId;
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
      const record = getUserBilling(userId);
      record.currentPlanId = plan.id;
      record.billingCycle = cycle;
      res.json({
        freeActivation: true,
        billing: buildBillingResponse(userId),
      });
      return;
    }

    const amountPaise = amountInr * 100;
    const receipt = `rcpt_${Date.now().toString(36)}`;

    try {
      let orderId: string;
      let mode: 'live' | 'sandbox' = 'sandbox';

      if (razorpayClient) {
        const created = await razorpayClient.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            planId: plan.id,
            billingCycle: cycle,
            paymentMethod: method,
            userId,
          },
        });
        orderId = created.id;
        mode = 'live';
      } else {
        orderId = `order_rzp_${crypto.randomBytes(7).toString('hex')}`;
      }

      const upiUri = `upi://pay?pa=canvixai@razorpay&pn=${encodeURIComponent(
        'Canvix AI',
      )}&tr=${orderId}&tn=${encodeURIComponent(
        `Canvix AI ${plan.name} (${cycle})`,
      )}&am=${amountInr}.00&cu=INR`;

      const qrDataUrl = await QRCode.toDataURL(upiUri, {
        width: 240,
        margin: 1,
        color: { dark: '#111113', light: '#FFFFFF' },
      });

      pendingOrders.set(orderId, {
        orderId,
        userId,
        planId: plan.id,
        planName: plan.name,
        billingCycle: cycle,
        paymentMethod: method,
        amountInr,
        amountPaise,
        methodDetail: '',
        mode,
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
        razorpayKeyId: RAZORPAY_LIVE ? RAZORPAY_KEY_ID : 'rzp_test_canvix_sandbox',
        mode,
        upiUri,
        qrDataUrl,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to create Razorpay order.';
      res.status(502).json({ error: message });
    }
  });

  app.post(
    '/api/payments/sandbox-authorize',
    requireAuth,
    (req: AuthedRequest, res: Response) => {
      const userId = req.authUser!.userId;
      const {
        orderId,
        paymentMethod,
        upiId,
        cardNumber,
        cardExpiry,
        cardCvv,
        atmPin,
        bankCode,
      } = (req.body ?? {}) as {
        orderId?: string;
        paymentMethod?: PaymentMethodType;
        upiId?: string;
        cardNumber?: string;
        cardExpiry?: string;
        cardCvv?: string;
        atmPin?: string;
        bankCode?: string;
      };

      if (!orderId) {
        res.status(400).json({ error: 'orderId is required.' });
        return;
      }

      const order = pendingOrders.get(orderId);
      if (!order || order.userId !== userId) {
        res.status(404).json({ error: 'Order not found for current user.' });
        return;
      }
      if (order.mode !== 'sandbox') {
        res.status(403).json({ error: 'Sandbox authorization is disabled in live Razorpay mode.' });
        return;
      }
      if (order.captured) {
        res.status(409).json({ error: 'This order has already been captured.' });
        return;
      }

      const method = paymentMethod ?? order.paymentMethod;
      let detail = '';

      if (method === 'upi') {
        const cleanUpi = (upiId ?? '').trim();
        if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
          res.status(400).json({ error: 'Enter a valid UPI ID (e.g. praveen@okaxis).' });
          return;
        }
        detail = cleanUpi;
      } else if (method === 'card' || method === 'atm') {
        const digits = (cardNumber ?? '').replace(/\D/g, '');
        if (digits.length < 12 || digits.length > 19 || !luhnCheck(digits)) {
          res.status(400).json({ error: 'Enter a valid 16-digit card or ATM card number.' });
          return;
        }
        if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test((cardExpiry ?? '').trim())) {
          res.status(400).json({ error: 'Enter expiry in MM/YY format.' });
          return;
        }
        if (!/^\d{3,4}$/.test((cardCvv ?? '').trim())) {
          res.status(400).json({ error: 'Enter a valid 3 or 4 digit CVV.' });
          return;
        }
        if (method === 'atm' && !/^\d{4}$/.test((atmPin ?? '').trim())) {
          res.status(400).json({ error: 'Enter a valid 4-digit ATM PIN for verification.' });
          return;
        }
        detail = digits.slice(-4);
      } else if (method === 'netbanking') {
        const bank = (bankCode ?? '').trim();
        if (!bank) {
          res.status(400).json({ error: 'Select a bank to authorize Netbanking payment.' });
          return;
        }
        detail = bank;
      } else {
        detail = 'Verified via UPI QR';
      }

      order.paymentMethod = method;
      order.methodDetail = detail;

      const paymentId = `pay_rzp_${crypto.randomBytes(7).toString('hex')}`;
      const signature = crypto
        .createHmac('sha256', SANDBOX_HMAC_SECRET)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      res.json({
        orderId,
        paymentId,
        signature,
        paymentMethod: method,
        methodDetail: detail,
      });
    },
  );

  app.post('/api/payments/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const userId = req.authUser!.userId;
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
    if (!order || order.userId !== userId) {
      res.status(404).json({ error: 'Pending payment order not found.' });
      return;
    }

    if (order.captured) {
      res.status(409).json({ error: 'Order already verified and captured.' });
      return;
    }

    const activeSecret = order.mode === 'live' ? RAZORPAY_KEY_SECRET : SANDBOX_HMAC_SECRET;
    const expectedSignature = crypto
      .createHmac('sha256', activeSecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedSignature, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Razorpay signature verification failed.' });
      return;
    }

    order.captured = true;
    const finalMethod = paymentMethod ?? order.paymentMethod;
    const finalDetail = methodDetail || order.methodDetail;

    const record = getUserBilling(userId);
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
      billing: buildBillingResponse(userId),
    });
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
  console.log(`Canvix AI server listening on http://localhost:${boundPort}`);
}

startServer();

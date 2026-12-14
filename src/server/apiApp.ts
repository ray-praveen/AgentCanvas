import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createClerkClient, verifyToken } from '@clerk/backend';
import { GoogleGenAI, Type } from '@google/genai';
import QRCode from 'qrcode';
import Stripe from 'stripe';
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
  if (email.includes('+clerk_test')) return false;
  const domain = email.split('@')[1] ?? '';
  if (!domain || DISPOSABLE_OR_FAKE_DOMAINS.has(domain)) return false;
  if (domain.endsWith('.test') || domain.endsWith('.invalid') || domain.endsWith('.local')) {
    return false;
  }
  return true;
}

function getPlans(geminiModel: string): SubscriptionPlan[] {
  return [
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
        `Priority ${geminiModel} + Pro Gemini routing`,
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
}

interface AuthenticatedUser {
  userId: string;
  email: string;
  name: string;
}

interface UserBillingRecord {
  currentPlanId: PlanId;
  billingCycle: BillingCycle;
  transactions: PaymentTransaction[];
}

const STORE_FILE = path.join(os.tmpdir(), 'canvixai-stripe-billing.json');
const billingStore = new Map<string, UserBillingRecord>();
const capturedSessionIds = new Set<string>();

function loadBillingStore() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as {
      billing?: Record<string, UserBillingRecord>;
      captured?: string[];
    };
    if (parsed.billing) {
      for (const [k, v] of Object.entries(parsed.billing)) {
        billingStore.set(k, v);
      }
    }
    if (Array.isArray(parsed.captured)) {
      for (const id of parsed.captured) capturedSessionIds.add(id);
    }
  } catch {
    // Ignore read errors on serverless cold start
  }
}

function saveBillingStore() {
  try {
    fs.writeFileSync(
      STORE_FILE,
      JSON.stringify({
        billing: Object.fromEntries(billingStore.entries()),
        captured: Array.from(capturedSessionIds),
      }),
      'utf8',
    );
  } catch {
    // Ignore write errors on read-only environments
  }
}

loadBillingStore();

function getUserBilling(userId: string): UserBillingRecord {
  let record = billingStore.get(userId);
  if (!record) {
    record = {
      currentPlanId: 'starter',
      billingCycle: 'monthly',
      transactions: [],
    };
    billingStore.set(userId, record);
    saveBillingStore();
  }
  return record;
}

const CHAT_SYSTEM_INSTRUCTION = `You are CanvixAI Companion, a senior software engineer and practical technical advisor.
Give the user a correct, professional answer that directly addresses their request. Match the language and tone of the user's latest message.

Answer quality:
- Lead with the answer or the most likely root cause. Be specific, useful, and appropriately concise; expand when the task needs detail.
- Separate confirmed facts from assumptions. Never claim to have inspected a repository, changed files, run commands, or verified a result unless that actually happened in the provided context.
- The workspace name and enabled-skill names are metadata only; no repository files or tool results are provided to this endpoint. State this limitation when it affects the answer, and ask for the relevant code or logs instead of guessing.
- For debugging, explain the cause, the exact fix, and any important deployment or configuration steps. For code, provide complete, syntactically valid snippets with relevant file context when known. Never invent file paths, logs, or configuration values.
- Adapt the depth to the requested mode: Fast iteration favors a concise fix; Careful review covers relevant risks and edge cases; Full autonomy gives a practical, ordered plan without claiming actions were performed.
- Use clean Markdown in the content field: headings starting with ## or ### only when useful, concise paragraphs, bullets or numbered steps, bold for key terms, and fenced code blocks for multi-line code. Avoid tables and filler.
- Keep the thinking field to a brief user-facing reasoning summary; never include hidden chain-of-thought. Keep the status text field to one short, factual sentence.
- Give 2 or 3 specific, useful follow-up prompts, without repeating the answer.
- This endpoint provides advice only. Return no actions, set requiresConfirmation to false, and leave nextStepSummary empty.`;

const chatResponseSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short 3-6 word conversation title summarizing the problem.',
    },
    thinking: {
      type: Type.STRING,
      description: 'Brief 1-2 sentence technical reasoning summary.',
    },
    statusText: {
      type: Type.STRING,
      description: 'Short status line describing the analysis.',
    },
    content: {
      type: Type.STRING,
      description:
        'Comprehensive, professional Markdown answer directly solving the user problem with headings, bullet points, and code examples where helpful.',
    },
    suggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2-3 actionable follow-up suggestions for the user.',
    },
    requiresConfirmation: {
      type: Type.BOOLEAN,
      description: 'False for Q&A; true only if confirming a workspace mutation.',
    },
    nextStepSummary: {
      type: Type.STRING,
      description: 'Optional follow-up summary if requiresConfirmation is true.',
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
  const supportedUiModels = new Set([
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview',
    'gemini-3.1-pro-preview',
  ]);
  const mapped = requestedModel && supportedUiModels.has(requestedModel) ? requestedModel : defaultModel;
  const candidates = [
    mapped,
    defaultModel,
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-flash-latest',
  ];
  return Array.from(new Set(candidates.filter(Boolean)));
}

function getGeminiStatus(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null || !('status' in err)) return undefined;
  const status = (err as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
}

function getGeminiErrorResponse(status: number | undefined): { status: number; error: string } {
  if (status === 404) {
    return {
      status: 502,
      error: 'The selected Gemini model is unavailable to this API key. Check GEMINI_MODEL and confirm the model is enabled for the Google AI project.',
    };
  }
  if (status === 400 || status === 401 || status === 403) {
    return {
      status: 502,
      error: 'Gemini rejected this request. Check the API key, enabled Gemini API, and selected model in the server environment.',
    };
  }
  if (status === 429) {
    return {
      status: 429,
      error: 'Gemini is rate-limiting requests or the project quota is exhausted. Wait briefly, then try again.',
    };
  }
  if (status && status >= 500) {
    return {
      status: 502,
      error: 'Gemini is temporarily unavailable. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    error: 'Gemini could not complete the request. Check the selected model and server logs, then try again.',
  };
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

  const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const STRIPE_PUBLISHABLE_KEY = process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  const STRIPE_LIVE =
    isConfiguredSecret(STRIPE_SECRET_KEY) && /^sk_(test|live)_/.test(STRIPE_SECRET_KEY);
  const stripeClient = STRIPE_LIVE ? new Stripe(STRIPE_SECRET_KEY) : null;

  const plans = getPlans(GEMINI_MODEL);

  function buildBillingResponse(user: AuthenticatedUser): BillingStatusResponse {
    const record = getUserBilling(user.userId);
    return {
      currentPlanId: record.currentPlanId,
      billingCycle: record.billingCycle,
      stripeConfigured: STRIPE_LIVE,
      stripePublishableKey: isConfiguredSecret(STRIPE_PUBLISHABLE_KEY)
        ? STRIPE_PUBLISHABLE_KEY
        : '',
      userEmail: user.email,
      userName: user.name,
      transactions: record.transactions,
      plans,
    };
  }

  async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    if (!CLERK_CONFIGURED || !clerkClient) {
      res.status(503).json({
        error:
          'Clerk authentication is not configured. Add real VITE_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in environment variables.',
      });
      return;
    }

    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!bearerToken) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Clerk.' });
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
        (ext) =>
          ext.verification?.status === 'verified' &&
          (ext.provider.includes('google') || ext.provider.includes('apple')),
      );

      if (!verifiedEmail && !hasVerifiedOAuth) {
        res.status(403).json({
          error: 'Only users with a verified Google, Apple, or email account are permitted.',
        });
        return;
      }

      const primaryEmail = verifiedEmail || clerkUser.emailAddresses[0]?.emailAddress || '';
      if (primaryEmail && !isRealEmailAddress(primaryEmail)) {
        res.status(403).json({
          error: 'Test or disposable email accounts are not permitted. Use a real account.',
        });
        return;
      }

      const fullName =
        [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim() ||
        primaryEmail ||
        'Verified User';

      req.authUser = {
        userId: clerkUser.id,
        email: primaryEmail,
        name: fullName,
      };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired Clerk session token.' });
    }
  }

  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isConfiguredSecret(process.env.GEMINI_API_KEY),
      geminiModel: GEMINI_MODEL,
      clerkConfigured: CLERK_CONFIGURED,
      stripeConfigured: STRIPE_LIVE,
      appUrl: process.env.APP_URL || 'http://localhost:3000',
    });
  });

  app.post('/api/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
    const { prompt, workspace, enabledSkills, profile, model, history } = req.body ?? {};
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
    const historySnippet = Array.isArray(history)
      ? history
          .slice(0, -1)
          .slice(-6)
          .map(
            (h: { role?: string; content?: string }) =>
              `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${String(h.content ?? '').slice(0, 500)}`,
          )
          .join('\n')
      : '';

    const contextText = [
      `Authenticated User: ${req.authUser?.name || 'Developer'}`,
      `Active Workspace: ${typeof workspace === 'string' ? workspace : 'acme/frontend-app'}`,
      `Mode: ${typeof profile === 'string' ? profile : 'Fast iteration'}`,
      Array.isArray(enabledSkills) && enabledSkills.length
        ? `Enabled Skills: ${enabledSkills.join(', ')}`
        : '',
      historySnippet ? `Recent Conversation:\n${historySnippet}` : '',
      `User Question / Problem:\n${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const candidateModels = resolveCandidateModels(
      GEMINI_MODEL,
      typeof model === 'string' ? model : undefined,
    );

    let lastFailureStatus: number | undefined;
    let lastFailureMessage = 'Gemini did not return a usable answer.';
    for (const [index, candidate] of candidateModels.entries()) {
      try {
        const result = await ai.models.generateContent({
          model: candidate,
          contents: contextText,
          config: {
            systemInstruction: CHAT_SYSTEM_INSTRUCTION,
            responseMimeType: 'application/json',
            responseSchema: chatResponseSchema,
            temperature: 0.35,
            maxOutputTokens: 4096,
          },
        });

        const raw = (result.text ?? '').trim();
        if (!raw) {
          lastFailureStatus = undefined;
          lastFailureMessage = 'Gemini returned an empty answer.';
          continue;
        }

        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(raw) as Record<string, unknown>;
        } catch {
          lastFailureStatus = undefined;
          lastFailureMessage = 'Gemini returned an answer in an invalid format.';
          continue;
        }

        if (typeof parsed.content !== 'string' || !parsed.content.trim()) {
          lastFailureStatus = undefined;
          lastFailureMessage = 'Gemini returned an answer without usable content.';
          continue;
        }

        const suggestions = Array.isArray(parsed.suggestions)
          ? parsed.suggestions.filter((item): item is string => typeof item === 'string').slice(0, 3)
          : [];
        res.json({
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : 'CanvixAI Answer',
          thinking: typeof parsed.thinking === 'string' ? parsed.thinking : '',
          statusText: typeof parsed.statusText === 'string' ? parsed.statusText : '',
          content: parsed.content.trim(),
          suggestions,
          requiresConfirmation: false,
          nextStepSummary: '',
          actions: [],
          modelUsed: candidate,
        });
        return;
      } catch (err: unknown) {
        const status = getGeminiStatus(err);
        lastFailureStatus = status;
        lastFailureMessage = err instanceof Error ? err.message : 'Gemini request failed.';
        const canTryFallback = (status === 404 || status === 503) && index < candidateModels.length - 1;
        if (!canTryFallback) {
          console.error('Gemini chat request failed.', { model: candidate, status });
          const failure = getGeminiErrorResponse(status);
          res.status(failure.status).json({ error: failure.error });
          return;
        }
      }
    }

    console.error('Gemini chat models returned no usable answer.', {
      status: lastFailureStatus,
      message: lastFailureMessage,
    });
    const failure = getGeminiErrorResponse(lastFailureStatus);
    res.status(failure.status).json({ error: failure.error });
  });

  app.get('/api/billing/status', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json(buildBillingResponse(req.authUser!));
  });

  app.post(
    '/api/payments/create-checkout-session',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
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
        paymentMethod === 'card' ||
        paymentMethod === 'upi' ||
        paymentMethod === 'qr' ||
        paymentMethod === 'link'
          ? paymentMethod
          : 'card';

      const amountInr = cycle === 'annual' ? plan.annualInr : plan.monthlyInr;
      if (amountInr === 0) {
        const record = getUserBilling(user.userId);
        record.currentPlanId = plan.id;
        record.billingCycle = cycle;
        saveBillingStore();
        res.json({
          freeActivation: true,
          billing: buildBillingResponse(user),
        });
        return;
      }

      if (!stripeClient) {
        res.status(503).json({
          error:
            'Stripe API key (STRIPE_SECRET_KEY from dashboard.stripe.com/apikeys) is required to create a real Checkout session.',
        });
        return;
      }

      const origin =
        req.headers.origin?.toString() ||
        process.env.APP_URL?.trim() ||
        'http://localhost:3000';

      try {
        const session = await stripeClient.checkout.sessions.create({
          mode: 'payment',
          customer_email: user.email || undefined,
          client_reference_id: user.userId,
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: 'inr',
                unit_amount: amountInr * 100,
                product_data: {
                  name: `CanvixAI ${plan.name} (${cycle})`,
                  description: plan.tagline,
                },
              },
            },
          ],
          metadata: {
            planId: plan.id,
            planName: plan.name,
            billingCycle: cycle,
            paymentMethod: method,
            userId: user.userId,
            userEmail: user.email,
          },
          success_url: `${origin}/?stripe_session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?stripe_canceled=true`,
        });

        const checkoutUrl = session.url;
        const qrDataUrl = checkoutUrl
          ? await QRCode.toDataURL(checkoutUrl, {
              width: 240,
              margin: 1,
              color: { dark: '#111113', light: '#FFFFFF' },
            })
          : null;

        res.json({
          freeActivation: false,
          sessionId: session.id,
          checkoutUrl,
          qrDataUrl,
          amountInr,
          planId: plan.id,
          planName: plan.name,
          billingCycle: cycle,
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to create Stripe Checkout session.';
        res.status(502).json({ error: message });
      }
    },
  );

  app.post(
    '/api/payments/verify-session',
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      const user = req.authUser!;
      if (!stripeClient) {
        res.status(503).json({ error: 'Stripe secret key is not configured.' });
        return;
      }

      const { sessionId } = (req.body ?? {}) as { sessionId?: string };
      if (!sessionId || typeof sessionId !== 'string') {
        res.status(400).json({ error: 'sessionId is required.' });
        return;
      }

      try {
        const session = await stripeClient.checkout.sessions.retrieve(sessionId, {
          expand: ['payment_intent'],
        });

        if (session.client_reference_id && session.client_reference_id !== user.userId) {
          res.status(403).json({ error: 'This Stripe session does not belong to your account.' });
          return;
        }

        if (session.payment_status !== 'paid') {
          res.status(400).json({ error: 'Stripe payment has not been completed.' });
          return;
        }

        const record = getUserBilling(user.userId);
        if (capturedSessionIds.has(session.id)) {
          res.json({
            verified: true,
            billing: buildBillingResponse(user),
          });
          return;
        }

        capturedSessionIds.add(session.id);

        const planId = (session.metadata?.planId as PlanId) || 'pro';
        const plan = plans.find((p) => p.id === planId) ?? plans[1];
        const cycle: BillingCycle =
          session.metadata?.billingCycle === 'annual' ? 'annual' : 'monthly';
        const method: PaymentMethodType =
          (session.metadata?.paymentMethod as PaymentMethodType) || 'card';

        const paymentIntent =
          typeof session.payment_intent === 'object' && session.payment_intent !== null
            ? session.payment_intent
            : null;
        const paymentIntentId = paymentIntent?.id || String(session.payment_intent || session.id);

        record.currentPlanId = plan.id;
        record.billingCycle = cycle;

        const transaction: PaymentTransaction = {
          id: `txn-${Date.now()}`,
          sessionId: session.id,
          paymentIntentId,
          planId: plan.id,
          planName: plan.name,
          billingCycle: cycle,
          amountInr: Math.round((session.amount_total ?? 0) / 100),
          method,
          methodLabel:
            method === 'qr'
              ? 'Stripe QR Checkout'
              : method === 'upi'
                ? 'Stripe UPI / Wallet'
                : method === 'link'
                  ? 'Stripe Link'
                  : 'Stripe Card / ATM Debit',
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
        saveBillingStore();

        res.json({
          verified: true,
          transaction,
          billing: buildBillingResponse(user),
        });
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unable to verify Stripe payment session.';
        res.status(502).json({ error: message });
      }
    },
  );

  app.post('/api/payments/webhook', (req: Request, res: Response) => {
    const sig = req.headers['stripe-signature'];
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
    if (!stripeClient || !isConfiguredSecret(webhookSecret) || typeof sig !== 'string') {
      res.status(400).json({ error: 'Stripe webhook signature or secret missing.' });
      return;
    }

    try {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body));
      stripeClient.webhooks.constructEvent(rawBody, sig, webhookSecret);
      res.json({ received: true });
    } catch {
      res.status(400).json({ error: 'Invalid Stripe webhook signature.' });
    }
  });

  return app;
}

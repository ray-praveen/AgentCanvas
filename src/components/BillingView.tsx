import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Link2,
  Lock,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  BillingCycle,
  BillingStatusResponse,
  PaymentMethodType,
  PaymentTransaction,
  PlanId,
  SubscriptionPlan,
} from '../types/workspace';

interface BillingViewProps {
  billing: BillingStatusResponse | null;
  isLoading: boolean;
  currentUser: { name: string; email: string };
  authedFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onBillingUpdated: (next: BillingStatusResponse) => void;
  initialStripeSessionId?: string | null;
  initialStripeCanceled?: boolean;
  onClearStripeQuery?: () => void;
}

interface ActiveStripeSession {
  sessionId: string;
  checkoutUrl: string | null;
  qrDataUrl: string | null;
  amountInr: number;
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
}

const PAYMENT_OPTIONS: {
  id: PaymentMethodType;
  label: string;
  description: string;
  icon: typeof CreditCard;
}[] = [
  {
    id: 'card',
    label: 'Card / ATM Debit',
    description: 'Visa, Mastercard, RuPay, Maestro & ATM Debit cards via Stripe',
    icon: CreditCard,
  },
  {
    id: 'qr',
    label: 'Scan QR Code',
    description: 'Scan Stripe Checkout QR on mobile for instant payment',
    icon: QrCode,
  },
  {
    id: 'upi',
    label: 'UPI / Wallet',
    description: 'Google Pay, Apple Pay, or UPI via Stripe Checkout',
    icon: Smartphone,
  },
  {
    id: 'link',
    label: 'Stripe Link',
    description: '1-click saved Stripe Link checkout',
    icon: Link2,
  },
];

export function BillingView({
  billing,
  isLoading,
  currentUser,
  authedFetch,
  onBillingUpdated,
  initialStripeSessionId,
  initialStripeCanceled,
  onClearStripeQuery,
}: BillingViewProps) {
  const realUserName = currentUser.name || billing?.userName || '';
  const realUserEmail = currentUser.email || billing?.userEmail || '';

  const [cycle, setCycle] = useState<BillingCycle>(billing?.billingCycle ?? 'monthly');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [method, setMethod] = useState<PaymentMethodType>('card');
  const [session, setSession] = useState<ActiveStripeSession | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);
  const [verifyingSession, setVerifyingSession] = useState(false);
  const [error, setError] = useState<string | null>(
    initialStripeCanceled ? 'Stripe Checkout was canceled. No charge was made.' : null,
  );
  const [successTxn, setSuccessTxn] = useState<PaymentTransaction | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [inspectedTxn, setInspectedTxn] = useState<PaymentTransaction | null>(null);

  useEffect(() => {
    if (billing?.billingCycle) setCycle(billing.billingCycle);
  }, [billing?.billingCycle]);

  // Verify returning Stripe Checkout Session
  useEffect(() => {
    if (!initialStripeSessionId) return;
    let active = true;

    const verify = async () => {
      setVerifyingSession(true);
      setError(null);
      try {
        const res = await authedFetch('/api/payments/verify-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: initialStripeSessionId }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (active) setError(data.error || 'Unable to verify Stripe payment.');
          return;
        }
        if (active) {
          if (data.billing) onBillingUpdated(data.billing);
          if (data.transaction) setSuccessTxn(data.transaction);
          onClearStripeQuery?.();
        }
      } catch {
        if (active) setError('Network error verifying Stripe session.');
      } finally {
        if (active) setVerifyingSession(false);
      }
    };

    verify();
    return () => {
      active = false;
    };
  }, [initialStripeSessionId, authedFetch, onBillingUpdated, onClearStripeQuery]);

  const plans = billing?.plans ?? [];
  const currentPlanId = billing?.currentPlanId ?? 'starter';
  const transactions = billing?.transactions ?? [];

  const handleChoosePlan = async (plan: SubscriptionPlan) => {
    setError(null);
    setSuccessTxn(null);
    setCreatingSession(true);

    try {
      const res = await authedFetch('/api/payments/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: plan.id,
          billingCycle: cycle,
          paymentMethod: method,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to create Stripe Checkout session.');
        return;
      }

      if (data.freeActivation && data.billing) {
        onBillingUpdated(data.billing);
        setSelectedPlan(null);
        setSession(null);
        return;
      }

      setSelectedPlan(plan);
      setSession(data as ActiveStripeSession);
    } catch {
      setError('Network error reaching Stripe Checkout endpoint.');
    } finally {
      setCreatingSession(false);
    }
  };

  const handleCopyCheckoutUrl = async () => {
    if (!session?.checkoutUrl) return;
    try {
      await navigator.clipboard.writeText(session.checkoutUrl);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1500);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto px-6 md:px-8 py-7 page-enter">
      <div className="max-w-[920px] mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">
                Billing &amp; Stripe Checkout
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#202025] border border-[#32323A] text-[11px] ${
                  billing?.stripeConfigured ? 'text-emerald-400' : 'text-[#A1A1AA]'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>{billing?.stripeConfigured ? 'Stripe Connected' : 'Stripe API'}</span>
              </span>
            </div>
            <p className="text-[13px] text-[#9A9AA1]">
              Authenticated as{' '}
              <span className="text-[#E4E4E7] font-medium">
                {realUserEmail || realUserName}
              </span>
              . Pay securely via Stripe Checkout (Cards, ATM Debit, QR, UPI, Apple Pay, Google Pay,
              Link).
            </p>
          </div>

          <div className="p-1 rounded-xl bg-[#1E1E22] border border-[#2C2C32] inline-flex items-center gap-1">
            {(['monthly', 'annual'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCycle(c)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors inline-flex items-center gap-1.5 ${
                  cycle === c
                    ? 'bg-[#2A2A30] text-[#F4F4F5]'
                    : 'text-[#8A8A93] hover:text-[#D4D4D8]'
                }`}
              >
                <span className="capitalize">{c}</span>
                {c === 'annual' && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-[10px] text-emerald-400">
                    -17%
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Preferred Payment Method Selector */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          {PAYMENT_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = method === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMethod(opt.id)}
                className={`p-3 rounded-xl border text-left flex flex-col gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#24242A] border-[#454550] text-[#F4F4F5]'
                    : 'bg-[#19191D] border-[#28282E] text-[#9A9AA1] hover:text-[#F4F4F5]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-4 h-4" strokeWidth={1.6} />
                  {active && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                </div>
                <span className="text-[12.5px] font-medium">{opt.label}</span>
                <span className="text-[11px] text-[#71717A] leading-snug">{opt.description}</span>
              </button>
            );
          })}
        </div>

        {verifyingSession && (
          <div className="rounded-xl bg-[#1E1E24] border border-[#303038] px-4 py-3 text-[13px] text-[#D4D4D8]">
            Verifying your Stripe Checkout payment...
          </div>
        )}

        {successTxn && (
          <div className="rounded-xl bg-emerald-950/30 border border-emerald-700/50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-[13.5px] font-semibold text-[#F4F4F5]">
                  Stripe Payment Confirmed · {successTxn.planName} Plan Active
                </p>
                <p className="text-[12px] text-[#A1A1AA]">
                  Receipt <span className="font-mono">{successTxn.receiptNumber}</span> · ₹
                  {successTxn.amountInr.toLocaleString('en-IN')} via {successTxn.methodLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setInspectedTxn(successTxn)}
              className="h-8 px-3 rounded-lg bg-[#202024] border border-[#34343A] text-[12px] font-medium text-[#F4F4F5] hover:bg-[#2A2A30]"
            >
              View Receipt
            </button>
          </div>
        )}

        {error && !session && (
          <div className="rounded-xl bg-red-950/40 border border-red-800/50 px-4 py-3 text-[12.5px] text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {isLoading && plans.length === 0 ? (
            <div className="col-span-3 rounded-xl bg-[#1C1C1F] border border-[#2B2B30] p-6 text-[13px] text-[#9A9AA1]">
              Loading Stripe plans...
            </div>
          ) : (
            plans.map((plan) => {
              const price = cycle === 'annual' ? plan.annualInr : plan.monthlyInr;
              const isCurrent = currentPlanId === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl bg-[#1C1C1F] border p-5 flex flex-col justify-between gap-5 transition-colors ${
                    plan.id === 'pro'
                      ? 'border-[#45454E] shadow-[0_8px_32px_rgba(0,0,0,0.3)]'
                      : 'border-[#2B2B30]'
                  }`}
                >
                  <div className="flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-[16px] font-semibold text-[#F4F4F5]">
                          {plan.name}
                        </h2>
                        <p className="text-[12px] text-[#8A8A93] mt-1 leading-relaxed">
                          {plan.tagline}
                        </p>
                      </div>
                      {plan.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#26262C] border border-[#383840] text-[10.5px] font-medium text-[#E4E4E7] shrink-0">
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-[26px] font-bold text-[#F4F4F5] tabular-nums">
                        ₹{price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[12px] text-[#8A8A93]">
                        /{cycle === 'annual' ? 'year' : 'month'}
                      </span>
                    </div>

                    <ul className="flex flex-col gap-2">
                      {plan.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2 text-[12.5px] text-[#D4D4D8]"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    disabled={isCurrent || creatingSession}
                    onClick={() => handleChoosePlan(plan)}
                    className={`h-9 rounded-xl text-[13px] font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
                      isCurrent
                        ? 'bg-[#242428] border border-[#34343B] text-[#8A8A93] cursor-default'
                        : plan.id === 'pro'
                          ? 'bg-[#F4F4F5] text-[#141416] hover:bg-white'
                          : 'bg-[#242429] border border-[#36363E] text-[#F4F4F5] hover:bg-[#2F2F36]'
                    }`}
                  >
                    {isCurrent ? (
                      <span>Current Plan</span>
                    ) : creatingSession ? (
                      <span>Creating Stripe Session...</span>
                    ) : price === 0 ? (
                      <span>Switch to Starter</span>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Pay ₹{price.toLocaleString('en-IN')} via Stripe</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <section className="rounded-2xl bg-[#1A1A1D] border border-[#2B2B30] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#27272C] flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F4F4F5]">
              <Receipt className="w-4 h-4 text-[#9A9AA1]" />
              <span>Payment History &amp; Receipts</span>
            </div>
            <span className="text-[11.5px] font-mono text-[#71717A]">
              {transactions.length} transactions
            </span>
          </div>

          {transactions.length === 0 ? (
            <div className="p-6 text-[13px] text-[#8A8A93]">
              No captured payments yet. Select a plan above to pay via Stripe Checkout.
            </div>
          ) : (
            <div className="divide-y divide-[#27272C]">
              {transactions.map((txn) => (
                <div
                  key={txn.id}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-semibold text-[#F4F4F5]">
                        {txn.planName} ({txn.billingCycle})
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-950/40 border border-emerald-700/50 text-[10.5px] text-emerald-400">
                        {txn.status}
                      </span>
                    </div>
                    <span className="text-[11.5px] text-[#8A8A93]">
                      {txn.methodLabel} · {txn.createdAt} ·{' '}
                      <span className="font-mono">{txn.paymentIntentId}</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[13.5px] font-mono font-semibold text-[#F4F4F5]">
                      ₹{txn.amountInr.toLocaleString('en-IN')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setInspectedTxn(txn)}
                      className="h-7 px-2.5 rounded-md bg-[#232328] border border-[#34343B] text-[11.5px] text-[#D4D4D8] hover:text-white"
                    >
                      Receipt
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Stripe Checkout Session Modal (Hosted Redirect + QR Code) */}
      {session && selectedPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stripe payment checkout"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={() => setSession(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />
          <div className="relative my-auto w-full max-w-md rounded-2xl bg-[#1C1C20] border border-[#2F2F37] shadow-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-[#161619] border-b border-[#2A2A30] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#25252B] border border-[#34343C] flex items-center justify-center text-[#F4F4F5]">
                  <Lock className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[#F4F4F5]">
                    CanvixAI · {session.planName} ({session.billingCycle})
                  </h2>
                  <p className="text-[11.5px] font-mono text-[#8A8A93]">
                    ₹{session.amountInr.toLocaleString('en-IN')} INR · Stripe Checkout
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSession(null)}
                aria-label="Close checkout"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-white hover:bg-[#28282E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 flex flex-col items-center text-center gap-4">
              {session.qrDataUrl && (
                <div className="p-3 rounded-xl bg-white shadow-lg">
                  <img
                    src={session.qrDataUrl}
                    alt="Stripe Checkout QR Code"
                    className="w-44 h-44 block"
                  />
                </div>
              )}

              <p className="text-[12.5px] text-[#A1A1AA] leading-relaxed">
                Scan this QR code with your phone or open Stripe Checkout below to pay securely via
                Card, ATM Debit Card, Link, Apple Pay, Google Pay, or UPI.
              </p>

              <div className="w-full flex flex-col gap-2">
                {session.checkoutUrl && (
                  <a
                    href={session.checkoutUrl}
                    className="h-10 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-white transition-colors"
                  >
                    <span>Continue to Stripe Checkout</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}

                {session.checkoutUrl && (
                  <button
                    type="button"
                    onClick={handleCopyCheckoutUrl}
                    className="h-9 rounded-xl bg-[#232328] border border-[#34343B] text-[12px] text-[#D4D4D8] inline-flex items-center justify-center gap-1.5 hover:text-white"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUrl ? 'Checkout Link Copied' : 'Copy Stripe Checkout Link'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {inspectedTxn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Payment receipt"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={() => setInspectedTxn(null)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
          />
          <div className="relative my-auto w-full max-w-md rounded-xl bg-[#1C1C20] border border-[#2E2E35] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-[15px] font-semibold text-[#F4F4F5]">
                Receipt {inspectedTxn.receiptNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedTxn(null)}
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#8A8A93] hover:text-white hover:bg-[#2A2A30]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-lg bg-[#141416] border border-[#28282E] p-3.5 flex flex-col gap-2 text-[12.5px]">
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Plan</span>
                <span className="text-[#F4F4F5] font-medium">
                  {inspectedTxn.planName} ({inspectedTxn.billingCycle})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Amount Paid</span>
                <span className="text-[#F4F4F5] font-mono font-semibold">
                  ₹{inspectedTxn.amountInr.toLocaleString('en-IN')} INR
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Method</span>
                <span className="text-[#D4D4D8]">{inspectedTxn.methodLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Session ID</span>
                <span className="font-mono text-[#A1A1AA] truncate max-w-[200px]">
                  {inspectedTxn.sessionId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Payment Intent</span>
                <span className="font-mono text-[#A1A1AA] truncate max-w-[200px]">
                  {inspectedTxn.paymentIntentId}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Date</span>
                <span className="text-[#D4D4D8]">{inspectedTxn.createdAt}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

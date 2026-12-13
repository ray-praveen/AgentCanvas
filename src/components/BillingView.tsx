import { useEffect, useState } from 'react';
import { useUser } from '@clerk/clerk-react';
import {
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  KeyRound,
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
  authedFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onBillingUpdated: (next: BillingStatusResponse) => void;
}

interface ActiveOrderSession {
  orderId: string;
  amountInr: number;
  amountPaise: number;
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
  razorpayKeyId: string;
  upiUri: string | null;
  qrDataUrl: string | null;
}

const PAYMENT_TABS: {
  id: PaymentMethodType;
  label: string;
  icon: typeof QrCode;
}[] = [
  { id: 'qr', label: 'QR Code', icon: QrCode },
  { id: 'upi', label: 'UPI ID', icon: Smartphone },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'atm', label: 'ATM Card', icon: KeyRound },
  { id: 'netbanking', label: 'Netbanking', icon: Building2 },
];

const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra'];

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function formatCardDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function detectCardNetwork(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(d)) return 'Mastercard';
  if (/^(60|65|81|82|508)/.test(d)) return 'RuPay';
  return 'Card';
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

const KNOWN_TEST_CARDS = new Set([
  '4111111111111111',
  '4242424242424242',
  '5555555555554444',
  '4000000000000002',
  '378282246310005',
]);

function validateRealCardDetails(
  method: 'card' | 'atm',
  cardNumber: string,
  cardExpiry: string,
  cardCvv: string,
  cardHolder: string,
  atmPin: string,
): string | null {
  const digits = cardNumber.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19 || !luhnCheck(digits)) {
    return 'Enter a valid card number.';
  }
  if (KNOWN_TEST_CARDS.has(digits) || /^(\d)\1+$/.test(digits)) {
    return 'Test or dummy card numbers are not accepted. Use a real card.';
  }
  const expMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(cardExpiry.trim());
  if (!expMatch) {
    return 'Enter expiry in MM/YY format.';
  }
  const expMonth = Number(expMatch[1]);
  const expYear = 2000 + Number(expMatch[2]);
  const now = new Date();
  if (
    expYear < now.getFullYear() ||
    (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)
  ) {
    return 'Card is expired. Enter a valid future expiry date.';
  }
  if (!/^\d{3,4}$/.test(cardCvv.trim())) {
    return 'Enter a valid 3 or 4 digit CVV.';
  }
  if (cardHolder.trim().length < 2) {
    return 'Enter the cardholder name as printed on the card.';
  }
  if (method === 'atm' && !/^\d{4}$/.test(atmPin.trim())) {
    return 'Enter your 4-digit ATM PIN.';
  }
  return null;
}

export function BillingView({
  billing,
  isLoading,
  authedFetch,
  onBillingUpdated,
}: BillingViewProps) {
  const { user } = useUser();
  const realUserName =
    user?.fullName || user?.firstName || billing?.userName || '';
  const realUserEmail =
    user?.primaryEmailAddress?.emailAddress || billing?.userEmail || '';

  const [cycle, setCycle] = useState<BillingCycle>(billing?.billingCycle ?? 'monthly');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [method, setMethod] = useState<PaymentMethodType>('qr');
  const [order, setOrder] = useState<ActiveOrderSession | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successTxn, setSuccessTxn] = useState<PaymentTransaction | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [inspectedTxn, setInspectedTxn] = useState<PaymentTransaction | null>(null);

  // Real payment form inputs (no prefilled dummy/sample values)
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [cardHolder, setCardHolder] = useState(realUserName);
  const [atmPin, setAtmPin] = useState('');
  const [bankCode, setBankCode] = useState(BANKS[0]);

  useEffect(() => {
    if (billing?.billingCycle) setCycle(billing.billingCycle);
  }, [billing?.billingCycle]);

  useEffect(() => {
    if (realUserName && !cardHolder) setCardHolder(realUserName);
  }, [realUserName, cardHolder]);

  const plans = billing?.plans ?? [];
  const currentPlanId = billing?.currentPlanId ?? 'starter';
  const transactions = billing?.transactions ?? [];

  const handleChoosePlan = async (plan: SubscriptionPlan) => {
    setError(null);
    setSuccessTxn(null);
    setCreatingOrder(true);

    try {
      const res = await authedFetch('/api/payments/create-order', {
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
        setError(data.error || 'Failed to initialize Razorpay payment order.');
        return;
      }

      if (data.freeActivation && data.billing) {
        onBillingUpdated(data.billing);
        setSelectedPlan(null);
        setOrder(null);
        return;
      }

      setSelectedPlan(plan);
      setOrder(data as ActiveOrderSession);
    } catch {
      setError('Network error reaching Razorpay order endpoint.');
    } finally {
      setCreatingOrder(false);
    }
  };

  const handleVerifyPayment = async (payload: {
    orderId: string;
    paymentId: string;
    signature: string;
    paymentMethod: PaymentMethodType;
    methodDetail?: string;
  }) => {
    const res = await authedFetch('/api/payments/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Razorpay payment verification failed.');
    }
    if (data.billing) onBillingUpdated(data.billing);
    if (data.transaction) setSuccessTxn(data.transaction);
    setOrder(null);
    setSelectedPlan(null);
  };

  const handlePayNow = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!order || processingPayment) return;
    setError(null);

    if (method === 'upi') {
      const cleanUpi = upiId.trim();
      if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi) || /example|test|fake/i.test(cleanUpi)) {
        setError('Enter your real UPI ID (e.g. yourname@okicici).');
        return;
      }
    } else if (method === 'card' || method === 'atm') {
      const validationError = validateRealCardDetails(
        method,
        cardNumber,
        cardExpiry,
        cardCvv,
        cardHolder,
        atmPin,
      );
      if (validationError) {
        setError(validationError);
        return;
      }
    } else if (method === 'netbanking' && !bankCode.trim()) {
      setError('Select your bank to proceed.');
      return;
    }

    setProcessingPayment(true);
    try {
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Could not load Razorpay Checkout SDK.');
      }

      const methodDetail =
        method === 'upi'
          ? upiId.trim()
          : method === 'card' || method === 'atm'
            ? cardNumber.replace(/\D/g, '').slice(-4)
            : method === 'netbanking'
              ? bankCode
              : 'UPI QR';

      const rzp = new window.Razorpay({
        key: order.razorpayKeyId,
        amount: order.amountPaise,
        currency: 'INR',
        name: 'CanvixAI',
        description: `${order.planName} (${order.billingCycle})`,
        order_id: order.orderId,
        prefill: {
          name: cardHolder.trim() || realUserName,
          email: realUserEmail,
          ...(method === 'upi' ? { vpa: upiId.trim() } : {}),
        },
        notes: {
          planId: order.planId,
          paymentMethod: method,
          methodDetail,
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await handleVerifyPayment({
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
              paymentMethod: method,
              methodDetail,
            });
          } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Verification error.');
          } finally {
            setProcessingPayment(false);
          }
        },
        modal: {
          ondismiss: () => setProcessingPayment(false),
        },
        theme: { color: '#18181A' },
      });
      rzp.open();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Payment initialization failed.');
      setProcessingPayment(false);
    }
  };

  const copyUpiUri = async () => {
    if (!order?.upiUri) return;
    try {
      await navigator.clipboard.writeText(order.upiUri);
    } catch {
      // Ignore clipboard failures
    }
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 1500);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto px-6 md:px-8 py-7 page-enter">
      <div className="max-w-[920px] mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">
                Billing &amp; Razorpay Checkout
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#202025] border border-[#32323A] text-[11px] ${
                  billing?.razorpayConfigured ? 'text-emerald-400' : 'text-[#A1A1AA]'
                }`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span>
                  {billing?.razorpayConfigured ? 'Razorpay Live Gateway' : 'Razorpay Gateway'}
                </span>
              </span>
            </div>
            <p className="text-[13px] text-[#9A9AA1]">
              Authenticated as{' '}
              <span className="text-[#E4E4E7] font-medium">
                {realUserEmail || realUserName}
              </span>
              . Pay securely via UPI QR, UPI ID, Credit/Debit Card, ATM Card, or Netbanking.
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

        {successTxn && (
          <div className="rounded-xl bg-emerald-950/30 border border-emerald-700/50 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-[13.5px] font-semibold text-[#F4F4F5]">
                  Payment captured · {successTxn.planName} Plan Active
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

        {error && !order && (
          <div className="rounded-xl bg-red-950/40 border border-red-800/50 px-4 py-3 text-[12.5px] text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {isLoading && plans.length === 0 ? (
            <div className="col-span-3 rounded-xl bg-[#1C1C1F] border border-[#2B2B30] p-6 text-[13px] text-[#9A9AA1]">
              Loading plans and Razorpay configuration...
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
                    disabled={isCurrent || creatingOrder}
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
                    ) : creatingOrder ? (
                      <span>Preparing Order...</span>
                    ) : price === 0 ? (
                      <span>Switch to Starter</span>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Pay ₹{price.toLocaleString('en-IN')}</span>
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
              No captured payments yet. Select a plan above to pay via Razorpay.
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
                      <span className="font-mono">{txn.paymentId}</span>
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

      {/* Live Razorpay Checkout Modal */}
      {order && selectedPlan && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Razorpay payment checkout"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={() => !processingPayment && setOrder(null)}
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
          />
          <div className="relative my-auto w-full max-w-2xl rounded-2xl bg-[#1C1C20] border border-[#2F2F37] shadow-2xl overflow-hidden flex flex-col max-h-[calc(100vh-2rem)]">
            <div className="px-5 py-4 bg-[#161619] border-b border-[#2A2A30] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#25252B] border border-[#34343C] flex items-center justify-center text-[#F4F4F5]">
                  <Lock className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-semibold text-[#F4F4F5]">
                    CanvixAI · {order.planName} ({order.billingCycle})
                  </h2>
                  <p className="text-[11.5px] font-mono text-[#8A8A93]">
                    Order {order.orderId} · ₹{order.amountInr.toLocaleString('en-IN')} INR
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={processingPayment}
                onClick={() => setOrder(null)}
                aria-label="Close checkout"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-white hover:bg-[#28282E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto">
              <div className="md:col-span-4 bg-[#17171A] border-b md:border-b-0 md:border-r border-[#2A2A30] p-3 flex md:flex-col gap-1.5 overflow-x-auto">
                {PAYMENT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = method === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setError(null);
                        setMethod(tab.id);
                      }}
                      className={`px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-[12.5px] font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[#26262C] text-[#F4F4F5] border border-[#383842]'
                          : 'text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#202024]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handlePayNow}
                className="md:col-span-8 p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col gap-4">
                  {error && (
                    <div className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-800/50 text-[12px] text-red-300">
                      {error}
                    </div>
                  )}

                  {method === 'qr' && (
                    <div className="flex flex-col items-center text-center gap-3">
                      {order.qrDataUrl ? (
                        <div className="p-3 rounded-xl bg-white shadow-lg">
                          <img
                            src={order.qrDataUrl}
                            alt="UPI Payment QR Code"
                            className="w-44 h-44 block"
                          />
                        </div>
                      ) : (
                        <div className="p-4 rounded-xl bg-[#141416] border border-[#28282E] text-[12.5px] text-[#9A9AA1]">
                          Click &ldquo;Open Razorpay QR Checkout&rdquo; below to generate a live
                          Razorpay UPI QR code for this order.
                        </div>
                      )}
                      {order.upiUri && (
                        <button
                          type="button"
                          onClick={copyUpiUri}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#232328] border border-[#34343B] text-[11.5px] text-[#D4D4D8] hover:text-white"
                        >
                          {copiedUpi ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedUpi ? 'UPI Link Copied' : 'Copy UPI Intent URI'}</span>
                        </button>
                      )}
                    </div>
                  )}

                  {method === 'upi' && (
                    <div className="flex flex-col gap-3">
                      <label className="text-[12px] text-[#9A9AA1]">Enter Your Real UPI ID</label>
                      <input
                        required
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="yourname@bankhandle"
                        className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13.5px] font-mono text-[#F4F4F5] focus:outline-none focus:border-[#45454E]"
                      />
                    </div>
                  )}

                  {(method === 'card' || method === 'atm') && (
                    <div className="flex flex-col gap-3">
                      <span className="text-[12px] font-medium text-[#D4D4D8]">
                        {method === 'atm'
                          ? 'Real ATM / RuPay Debit Card Details'
                          : 'Real Credit / Debit Card Details'}
                      </span>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11.5px] text-[#8A8A93]">
                          <span>Card Number</span>
                          <span className="font-mono text-[#D4D4D8]">
                            {detectCardNetwork(cardNumber)}
                          </span>
                        </div>
                        <input
                          required
                          inputMode="numeric"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardDigits(e.target.value))}
                          placeholder="Enter 16-digit card number"
                          className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13.5px] font-mono text-[#F4F4F5] focus:outline-none focus:border-[#45454E]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[11.5px] text-[#8A8A93]">Expiry (MM/YY)</label>
                          <input
                            required
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(e.target.value.slice(0, 5))}
                            placeholder="MM/YY"
                            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] font-mono text-[#F4F4F5] focus:outline-none"
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[11.5px] text-[#8A8A93]">CVV</label>
                          <input
                            required
                            type="password"
                            inputMode="numeric"
                            value={cardCvv}
                            onChange={(e) =>
                              setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))
                            }
                            placeholder="CVV"
                            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] font-mono text-[#F4F4F5] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[11.5px] text-[#8A8A93]">Cardholder Name</label>
                          <input
                            required
                            value={cardHolder}
                            onChange={(e) => setCardHolder(e.target.value)}
                            placeholder="Name on card"
                            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
                          />
                        </div>
                        {method === 'atm' && (
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[11.5px] text-[#8A8A93]">4-Digit ATM PIN</label>
                            <input
                              required
                              type="password"
                              inputMode="numeric"
                              value={atmPin}
                              onChange={(e) =>
                                setAtmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                              }
                              placeholder="••••"
                              className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] font-mono text-[#F4F4F5] focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {method === 'netbanking' && (
                    <div className="flex flex-col gap-2.5">
                      <label className="text-[12px] text-[#9A9AA1]">Select Your Bank</label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {BANKS.map((bank) => (
                          <button
                            key={bank}
                            type="button"
                            onClick={() => setBankCode(bank)}
                            className={`px-3 py-2.5 rounded-lg border text-left text-[12.5px] flex items-center justify-between transition-colors ${
                              bankCode === bank
                                ? 'bg-[#26262C] border-[#45454E] text-[#F4F4F5] font-medium'
                                : 'bg-[#141416] border-[#28282E] text-[#A1A1AA] hover:text-[#F4F4F5]'
                            }`}
                          >
                            <span>{bank}</span>
                            {bankCode === bank && <Check className="w-3.5 h-3.5 text-emerald-400" />}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#2A2A30] flex flex-wrap items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#8A8A93]">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Live Razorpay HMAC-SHA256 verification</span>
                  </span>
                  <button
                    type="submit"
                    disabled={processingPayment}
                    className="h-9 px-5 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold hover:bg-white disabled:opacity-50 transition-colors"
                  >
                    {processingPayment
                      ? 'Opening Razorpay...'
                      : method === 'qr'
                        ? `Open Razorpay QR · ₹${order.amountInr.toLocaleString('en-IN')}`
                        : `Pay ₹${order.amountInr.toLocaleString('en-IN')}`}
                  </button>
                </div>
              </form>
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
                <span className="text-[#8A8A93]">Order ID</span>
                <span className="font-mono text-[#A1A1AA]">{inspectedTxn.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8A8A93]">Payment ID</span>
                <span className="font-mono text-[#A1A1AA]">{inspectedTxn.paymentId}</span>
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

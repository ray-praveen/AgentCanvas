import { useRef, useState } from 'react';
import { useSignIn, useSignUp } from '@clerk/clerk-react';
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { CanvixLogo } from './Icons';

interface AuthGateProps {
  clerkEnabled: boolean;
}

type AuthMode = 'sign-in' | 'sign-up';

const BLOCKED_DOMAINS = new Set([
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
]);

function isRealEmail(raw: string): boolean {
  const email = raw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return false;
  if (email.includes('+clerk_test')) return false;
  const domain = email.split('@')[1] ?? '';
  return Boolean(domain) && !BLOCKED_DOMAINS.has(domain) && !domain.endsWith('.test');
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-2H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.4l3.2 2.3C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 8.3 2.5 5.1 4.6 3.6 7.4z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-3.8 0-5.1-2.5-5.4-3.8l-3.2 2.5c1.5 3 4.7 5 8.6 5z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-2H12v3.9h5.4c-.3 1.4-1.1 2.4-2 3.1l2.9 2.4c1.7-1.6 2.8-4 2.8-7.4z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

function ClerkAuthCard({
  mode,
  onSwitchMode,
  emailInputRef,
}: {
  mode: AuthMode;
  onSwitchMode: (mode: AuthMode) => void;
  emailInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { isLoaded: signInLoaded, signIn, setActive: setSignInActive } = useSignIn();
  const { isLoaded: signUpLoaded, signUp, setActive: setSignUpActive } = useSignUp();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [pendingVerification, setPendingVerification] = useState<'sign-up' | 'sign-in' | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOAuth = async (strategy: 'oauth_google' | 'oauth_apple') => {
    setError(null);
    if (!signInLoaded || !signUpLoaded || !signIn || !signUp) return;
    setSubmitting(true);
    try {
      const target = mode === 'sign-up' ? signUp : signIn;
      await target.authenticateWithRedirect({
        strategy,
        redirectUrl: '/sso-callback',
        redirectUrlComplete: '/',
      });
    } catch (err: unknown) {
      const msg =
        (err as { errors?: Array<{ longMessage?: string; message?: string }> })?.errors?.[0]
          ?.longMessage ||
        (err instanceof Error ? err.message : 'Unable to start social authentication.');
      setError(msg);
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isRealEmail(email)) {
      setError('Enter a real, valid email address (test or disposable emails are blocked).');
      return;
    }

    if (mode === 'sign-in') {
      if (!signInLoaded || !signIn) return;
      setSubmitting(true);
      try {
        const result = await signIn.create({
          identifier: email.trim(),
          password,
        });
        if (result.status === 'complete' && result.createdSessionId) {
          await setSignInActive({ session: result.createdSessionId });
        } else if (result.status === 'needs_first_factor') {
          const emailFactor = result.supportedFirstFactors?.find(
            (f) => f.strategy === 'email_code',
          );
          if (emailFactor && 'emailAddressId' in emailFactor) {
            await signIn.prepareFirstFactor({
              strategy: 'email_code',
              emailAddressId: emailFactor.emailAddressId,
            });
            setPendingVerification('sign-in');
          } else {
            setError('Additional verification is required to complete sign-in.');
          }
        } else {
          setError('Additional verification is required to complete sign-in.');
        }
      } catch (err: unknown) {
        const msg =
          (err as { errors?: Array<{ longMessage?: string; message?: string }> })?.errors?.[0]
            ?.longMessage ||
          (err instanceof Error ? err.message : 'Invalid email or password.');
        setError(msg);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!signUpLoaded || !signUp) return;
    if (fullName.trim().length < 2 || !/[a-zA-Z]/.test(fullName)) {
      setError('Please enter your real full name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const parts = fullName.trim().split(/\s+/);
      const created = await signUp.create({
        firstName: parts[0],
        lastName: parts.slice(1).join(' ') || undefined,
        emailAddress: email.trim(),
        password,
      });

      if (created.status === 'complete' && created.createdSessionId) {
        await setSignUpActive({ session: created.createdSessionId });
        return;
      }

      await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
      setPendingVerification('sign-up');
    } catch (err: unknown) {
      const msg =
        (err as { errors?: Array<{ longMessage?: string; message?: string }> })?.errors?.[0]
          ?.longMessage ||
        (err instanceof Error ? err.message : 'Unable to create account.');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (pendingVerification === 'sign-in') {
        if (!signInLoaded || !signIn) return;
        const result = await signIn.attemptFirstFactor({
          strategy: 'email_code',
          code: verificationCode.trim(),
        });
        if (result.status === 'complete' && result.createdSessionId) {
          await setSignInActive({ session: result.createdSessionId });
        } else {
          setError('Verification incomplete. Check the 6-digit code sent to your email.');
        }
        return;
      }

      if (!signUpLoaded || !signUp) return;
      const result = await signUp.attemptEmailAddressVerification({
        code: verificationCode.trim(),
      });
      if (result.status === 'complete' && result.createdSessionId) {
        await setSignUpActive({ session: result.createdSessionId });
      } else {
        setError('Verification incomplete. Check the 6-digit code sent to your email.');
      }
    } catch (err: unknown) {
      const msg =
        (err as { errors?: Array<{ longMessage?: string; message?: string }> })?.errors?.[0]
          ?.longMessage ||
        (err instanceof Error ? err.message : 'Invalid verification code.');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (pendingVerification) {
    return (
      <form
        onSubmit={handleVerifyEmailCode}
        className="w-full rounded-2xl bg-[#1C1C1F] border border-[#2B2B30] p-6 shadow-2xl flex flex-col gap-4"
      >
        <div className="flex flex-col gap-1">
          <h2 className="font-display text-[17px] font-semibold text-[#F4F4F5]">
            Verify your real email
          </h2>
          <p className="text-[12.5px] text-[#9A9AA1]">
            Enter the 6-digit Clerk verification code sent to{' '}
            <span className="text-[#F4F4F5] font-medium">{email}</span>.
          </p>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-800/50 text-[12px] text-red-300">
            {error}
          </div>
        )}

        <input
          required
          inputMode="numeric"
          value={verificationCode}
          onChange={(e) => setVerificationCode(e.target.value)}
          placeholder="123456"
          className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[14px] font-mono tracking-widest text-[#F4F4F5] focus:outline-none focus:border-[#45454E]"
        />

        <button
          type="submit"
          disabled={submitting}
          className="h-10 rounded-lg bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold hover:bg-white transition-colors"
        >
          {submitting ? 'Verifying...' : 'Verify & Enter Workspace'}
        </button>
      </form>
    );
  }

  return (
    <div className="w-full rounded-2xl bg-[#1C1C1F] border border-[#2B2B30] p-6 shadow-2xl flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[17px] font-semibold text-[#F4F4F5]">
          {mode === 'sign-in' ? 'Login to CanvixAI' : 'Get Started with CanvixAI'}
        </h2>
        <p className="text-[12.5px] text-[#9A9AA1]">
          Only verified Google, Apple, or real email accounts are permitted.
        </p>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-800/50 text-[12px] text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={submitting}
          onClick={() => handleOAuth('oauth_google')}
          className="h-10 px-3 rounded-xl bg-[#242428] border border-[#34343B] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#2C2C32] transition-colors inline-flex items-center justify-center gap-2"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </button>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleOAuth('oauth_apple')}
          className="h-10 px-3 rounded-xl bg-[#242428] border border-[#34343B] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#2C2C32] transition-colors inline-flex items-center justify-center gap-2"
        >
          <AppleIcon />
          <span>Continue with Apple</span>
        </button>
      </div>

      <div className="flex items-center gap-3 text-[11px] text-[#71717A]">
        <span className="h-px flex-1 bg-[#2A2A30]" />
        <span>OR CONTINUE WITH VERIFIED EMAIL</span>
        <span className="h-px flex-1 bg-[#2A2A30]" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {mode === 'sign-up' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="auth-name" className="text-[12px] text-[#9A9AA1]">
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-email" className="text-[12px] text-[#9A9AA1]">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-password" className="text-[12px] text-[#9A9AA1]">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        {/* Clerk bot-protection widget target */}
        <div id="clerk-captcha" />

        <button
          type="submit"
          disabled={submitting}
          className="h-10 mt-1 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-white disabled:opacity-50 transition-colors"
        >
          <span>
            {submitting
              ? 'Verifying...'
              : mode === 'sign-in'
                ? 'Login to Workspace'
                : 'Get Started'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-center text-[12px] text-[#8A8A93]">
          {mode === 'sign-in' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setError(null);
              onSwitchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
            }}
            className="text-[#F4F4F5] font-medium hover:underline"
          >
            {mode === 'sign-in' ? 'Get Started' : 'Login'}
          </button>
        </p>
      </form>
    </div>
  );
}

function StrictClerkRequiredCard({
  mode,
  onSwitchMode,
  emailInputRef,
}: {
  mode: AuthMode;
  onSwitchMode: (mode: AuthMode) => void;
  emailInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const blockAccess = (reason: string) => {
    setError(reason);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'sign-up' && (fullName.trim().length < 2 || !/[a-zA-Z]/.test(fullName))) {
      setError('Enter your real full name.');
      return;
    }
    if (!isRealEmail(email)) {
      setError('Test or disposable emails are blocked. Enter a real email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    blockAccess(
      'Clerk API authentication requires live VITE_CLERK_PUBLISHABLE_KEY & CLERK_SECRET_KEY in environment variables. Fake or unverified sessions are blocked.',
    );
  };

  return (
    <div className="w-full rounded-2xl bg-[#1C1C1F] border border-[#2B2B30] p-6 shadow-2xl flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[17px] font-semibold text-[#F4F4F5]">
          {mode === 'sign-in' ? 'Login to CanvixAI' : 'Get Started with CanvixAI'}
        </h2>
        <p className="text-[12.5px] text-[#9A9AA1]">
          Only verified Google, Apple, or real email accounts are permitted.
        </p>
      </div>

      {error && (
        <div className="px-3 py-2 rounded-lg bg-red-950/40 border border-red-800/50 text-[12px] text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() =>
            blockAccess(
              'Google OAuth requires live Clerk keys (VITE_CLERK_PUBLISHABLE_KEY & CLERK_SECRET_KEY) in .env / Vercel.',
            )
          }
          className="h-10 px-3 rounded-xl bg-[#242428] border border-[#34343B] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#2C2C32] transition-colors inline-flex items-center justify-center gap-2"
        >
          <GoogleIcon />
          <span>Continue with Google</span>
        </button>

        <button
          type="button"
          onClick={() =>
            blockAccess(
              'Apple OAuth requires live Clerk keys (VITE_CLERK_PUBLISHABLE_KEY & CLERK_SECRET_KEY) in .env / Vercel.',
            )
          }
          className="h-10 px-3 rounded-xl bg-[#242428] border border-[#34343B] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#2C2C32] transition-colors inline-flex items-center justify-center gap-2"
        >
          <AppleIcon />
          <span>Continue with Apple</span>
        </button>
      </div>

      <div className="flex items-center gap-3 text-[11px] text-[#71717A]">
        <span className="h-px flex-1 bg-[#2A2A30]" />
        <span>OR CONTINUE WITH VERIFIED EMAIL</span>
        <span className="h-px flex-1 bg-[#2A2A30]" />
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {mode === 'sign-up' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="auth-name" className="text-[12px] text-[#9A9AA1]">
              Full Name
            </label>
            <input
              id="auth-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
            />
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-email" className="text-[12px] text-[#9A9AA1]">
            Email address
          </label>
          <input
            ref={emailInputRef}
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@company.com"
            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="auth-password" className="text-[12px] text-[#9A9AA1]">
            Password
          </label>
          <input
            id="auth-password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            className="h-10 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <button
          type="submit"
          className="h-10 mt-1 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-white transition-colors"
        >
          <span>{mode === 'sign-in' ? 'Login to Workspace' : 'Get Started'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <p className="text-center text-[12px] text-[#8A8A93]">
          {mode === 'sign-in' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            onClick={() => {
              setError(null);
              onSwitchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
            }}
            className="text-[#F4F4F5] font-medium hover:underline"
          >
            {mode === 'sign-in' ? 'Get Started' : 'Login'}
          </button>
        </p>
      </form>
    </div>
  );
}

export function AuthGate({ clerkEnabled }: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>('sign-in');
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const jumpToMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setTimeout(() => emailInputRef.current?.focus(), 40);
  };

  return (
    <div className="h-screen w-screen bg-[#161618] text-[#EDEDEF] flex flex-col overflow-y-auto page-enter">
      <header className="w-full max-w-5xl mx-auto px-6 py-4 flex items-center justify-between shrink-0">
        <div className="inline-flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#202024] border border-[#303036] flex items-center justify-center text-[#F4F4F5]">
            <CanvixLogo className="w-5 h-5" />
          </div>
          <span className="font-display text-[16px] font-semibold tracking-tight text-[#F4F4F5]">
            CanvixAI
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => jumpToMode('sign-in')}
            className={`h-9 px-4 rounded-xl text-[13px] font-medium transition-colors ${
              mode === 'sign-in'
                ? 'bg-[#26262C] text-[#F4F4F5] border border-[#383842]'
                : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1F1F24]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => jumpToMode('sign-up')}
            className="h-9 px-4 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold hover:bg-white transition-colors"
          >
            Get Started
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-8">
        <div className="w-full max-w-[460px] flex flex-col items-center gap-6">
          <div className="flex flex-col items-center text-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1E23] border border-[#2E2E36] text-[11.5px] text-[#D4D4D8]">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>CanvixAI · Gemini Companion &amp; Automation Studio</span>
            </span>
            <h1 className="font-display text-[26px] font-semibold tracking-tight text-[#F4F4F5]">
              CanvixAI Workspace
            </h1>
            <p className="text-[13px] text-[#9A9AA1] max-w-[380px] leading-relaxed">
              Verified access with Google, Apple, or confirmed email via Clerk.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="w-full p-1 rounded-xl bg-[#1E1E22] border border-[#2B2B30] grid grid-cols-2 gap-1"
          >
            {(
              [
                { id: 'sign-in', label: 'Login' },
                { id: 'sign-up', label: 'Get Started' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={mode === tab.id}
                onClick={() => setMode(tab.id)}
                className={`h-8 rounded-lg text-[13px] font-medium transition-colors ${
                  mode === tab.id
                    ? 'bg-[#2A2A30] text-[#F4F4F5] shadow-sm'
                    : 'text-[#8A8A93] hover:text-[#D4D4D8]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {clerkEnabled ? (
            <ClerkAuthCard
              mode={mode}
              onSwitchMode={setMode}
              emailInputRef={emailInputRef}
            />
          ) : (
            <StrictClerkRequiredCard
              mode={mode}
              onSwitchMode={setMode}
              emailInputRef={emailInputRef}
            />
          )}

          <div className="inline-flex items-center gap-1.5 text-[11.5px] text-[#71717A]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Protected by Clerk real-user verification &amp; Stripe Checkout</span>
          </div>
        </div>
      </div>
    </div>
  );
}

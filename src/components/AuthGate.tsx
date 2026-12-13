import { useState } from "react";
import { SignIn, SignUp } from "@clerk/clerk-react";
import { ArrowRight, Check, Copy, KeyRound, Lock } from "lucide-react";
import { OpenHandsLogo } from "./Icons";

export interface LocalPreviewUser {
  name: string;
  email: string;
}

interface AuthGateProps {
  clerkEnabled: boolean;
  onPreviewAuth?: (user: LocalPreviewUser) => void;
}

type AuthMode = "sign-in" | "sign-up";

const ENV_SNIPPET = 'VITE_CLERK_PUBLISHABLE_KEY="pk_test_YOUR_KEY_HERE"';

export function AuthGate({ clerkEnabled, onPreviewAuth }: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [copied, setCopied] = useState(false);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handlePreviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim() || !onPreviewAuth) return;
    const derivedName =
      mode === "sign-up" && name.trim()
        ? name.trim()
        : email.trim().split("@")[0] || "Developer";
    onPreviewAuth({ name: derivedName, email: email.trim() });
  };

  return (
    <div className="h-screen w-screen bg-[#161618] text-[#EDEDEF] flex flex-col items-center px-4 py-10 overflow-y-auto page-enter">
      <div className="my-auto w-full max-w-[440px] flex flex-col items-center gap-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="w-11 h-11 rounded-xl bg-[#202024] border border-[#303036] flex items-center justify-center text-[#F4F4F5] shadow-lg">
            <OpenHandsLogo className="w-6 h-6" />
          </div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-[#F4F4F5]">
            CanvixAI Workspace
          </h1>
          <p className="text-[13px] text-[#9A9AA1] max-w-[340px] leading-relaxed">
            Sign in or create an account to open your coding, automation, and
            MCP workspace.
          </p>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="w-full p-1 rounded-xl bg-[#1E1E22] border border-[#2B2B30] grid grid-cols-2 gap-1"
        >
          {(
            [
              { id: "sign-in", label: "Sign In" },
              { id: "sign-up", label: "Sign Up" },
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
                  ? "bg-[#2A2A30] text-[#F4F4F5] shadow-sm"
                  : "text-[#8A8A93] hover:text-[#D4D4D8]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Live Clerk Auth or Local Preview Fallback */}
        {clerkEnabled ? (
          <div className="w-full flex justify-center">
            {mode === "sign-in" ? (
              <SignIn routing="virtual" />
            ) : (
              <SignUp routing="virtual" />
            )}
          </div>
        ) : (
          <div className="w-full flex flex-col gap-4">
            <form
              onSubmit={handlePreviewSubmit}
              className="w-full rounded-2xl bg-[#1C1C1F] border border-[#2B2B30] p-6 shadow-2xl flex flex-col gap-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-[17px] font-semibold text-[#F4F4F5]">
                  {mode === "sign-in"
                    ? "Sign in to continue"
                    : "Create your account"}
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#242428] border border-[#34343B] text-[11px] text-[#9A9AA1]">
                  <Lock className="w-3 h-3" />
                  <span>Clerk</span>
                </span>
              </div>

              {mode === "sign-up" && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="auth-name"
                    className="text-[12px] text-[#9A9AA1]"
                  >
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ada Lovelace"
                    className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-email"
                  className="text-[12px] text-[#9A9AA1]"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="developer@acme.dev"
                  className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="auth-password"
                  className="text-[12px] text-[#9A9AA1]"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] placeholder-[#6B6B74] focus:outline-none focus:border-[#45454E]"
                />
              </div>

              <button
                type="submit"
                className="h-9 mt-1 rounded-lg bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-white transition-colors"
              >
                <span>
                  {mode === "sign-in"
                    ? "Continue to Workspace"
                    : "Create Account"}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-center text-[12px] text-[#8A8A93]">
                {mode === "sign-in"
                  ? "Don't have an account? "
                  : "Already have an account? "}
                <button
                  type="button"
                  onClick={() =>
                    setMode(mode === "sign-in" ? "sign-up" : "sign-in")
                  }
                  className="text-[#F4F4F5] font-medium hover:underline"
                >
                  {mode === "sign-in" ? "Sign up" : "Sign in"}
                </button>
              </p>
            </form>

            {/* Setup banner for live Clerk key */}
            <div className="rounded-xl bg-[#1A1A1D] border border-[#2A2A30] p-3.5 flex flex-col gap-2 text-[11.5px] text-[#9A9AA1]">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#D4D4D8]">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>
                    Add your Clerk Publishable Key for live Clerk auth
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleCopySnippet}
                  className="inline-flex items-center gap-1 text-[11px] text-[#D4D4D8] hover:text-white"
                >
                  {copied ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
              <p className="leading-relaxed">
                Paste your{" "}
                <code className="font-mono text-[#E4E4E7]">pk_test_...</code>{" "}
                key from the Clerk Dashboard into{" "}
                <code className="font-mono text-[#E4E4E7]">
                  AgentCanvas/.env
                </code>{" "}
                and restart:
              </p>
              <pre className="px-2.5 py-1.5 rounded-md bg-[#141416] border border-[#28282E] font-mono text-[11px] text-[#D4D4D8] overflow-x-auto">
                <code>{ENV_SNIPPET}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ClerkProvider } from '@clerk/clerk-react';
import App from './App.tsx';
import './index.css';

function isRealClerkPublishableKey(rawKey: string): boolean {
  const key = rawKey.trim();
  if (!key || /YOUR_|PLACEHOLDER|EXAMPLE/i.test(key)) return false;
  const match = /^pk_(test|live)_([A-Za-z0-9+/=_-]+)$/.exec(key);
  if (!match) return false;
  try {
    const decoded = atob(match[2].replace(/-/g, '+').replace(/_/g, '/'));
    return decoded.includes('.') && decoded.endsWith('$');
  } catch {
    return false;
  }
}

const clerkPubKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() ?? '';
const isValidClerkKey = isRealClerkPublishableKey(clerkPubKey);

const clerkAppearance = {
  variables: {
    colorPrimary: '#F4F4F5',
    colorPrimaryForeground: '#141416',
    colorBackground: '#1C1C1F',
    colorInputBackground: '#141416',
    colorInputText: '#EDEDEF',
    colorText: '#EDEDEF',
    colorTextSecondary: '#9A9AA1',
    colorNeutral: '#A1A1AA',
    borderRadius: '0.75rem',
  },
  elements: {
    card: 'bg-[#1C1C1F] border border-[#2B2B30] shadow-2xl',
    headerTitle: 'text-[#F4F4F5] font-display',
    headerSubtitle: 'text-[#9A9AA1]',
    socialButtonsBlockButton:
      'bg-[#242428] border border-[#34343A] text-[#F4F4F5] hover:bg-[#2E2E34]',
    formButtonPrimary: 'bg-[#F4F4F5] text-[#141416] hover:bg-white font-semibold',
    formFieldInput: 'bg-[#141416] border border-[#2E2E35] text-[#F4F4F5]',
    footerActionLink: 'text-[#F4F4F5] hover:text-white underline',
  },
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isValidClerkKey ? (
      <ClerkProvider
        publishableKey={clerkPubKey}
        signInFallbackRedirectUrl="/"
        signUpFallbackRedirectUrl="/"
        afterSignOutUrl="/"
        appearance={clerkAppearance}
      >
        <App clerkEnabled />
      </ClerkProvider>
    ) : (
      <App clerkEnabled={false} />
    )}
  </StrictMode>,
);

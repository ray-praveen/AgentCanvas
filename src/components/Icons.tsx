import { Box, Cpu } from 'lucide-react';
import type { BrandKind } from '../types/workspace';

export function OpenHandsLogo({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5.5 19.5V10.5C5.5 9.67 6.17 9 7 9C7.83 9 8.5 9.67 8.5 10.5V14M8.5 13V6.5C8.5 5.67 9.17 5 10 5C10.83 5 11.5 5.67 11.5 6.5V13M11.5 7.5C11.5 6.67 12.17 6 13 6C13.83 6 14.5 6.67 14.5 7.5V15.5C14.5 18.26 12.26 20.5 9.5 20.5H8.5C6.84 20.5 5.5 19.16 5.5 17.5V19.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M22.5 19.5V10.5C22.5 9.67 21.83 9 21 9C20.17 9 19.5 9.67 19.5 10.5V14M19.5 13V6.5C19.5 5.67 18.83 5 18 5C17.17 5 16.5 5.67 16.5 6.5V13M16.5 7.5C16.5 6.67 15.83 6 15 6C14.17 6 13.5 6.67 13.5 7.5V15.5C13.5 18.26 15.74 20.5 18.5 20.5H19.5C21.16 20.5 22.5 19.16 22.5 17.5V19.5Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const BRAND_STYLES: Record<BrandKind, string> = {
  github: 'bg-[#111113] border-[#2F2F35] text-white',
  slack: 'bg-[#4A154B] border-white/10',
  tavily: 'bg-[#2563EB] border-white/10 text-white',
  linear: 'bg-[#5E6AD2] border-white/10 text-white',
  notion: 'bg-white border-white/15 text-[#111113] font-display font-bold text-sm',
  supabase: 'bg-[#3ECF8E] border-white/10 text-[#092E20]',
  sentry: 'bg-[#362D59] border-white/10 text-white',
  webflow: 'bg-[#146EF5] border-white/10 text-white font-display font-bold text-sm',
  ordinal: 'bg-[#27272B] border-[#35353B] text-[#D4D4D8]',
  datadog: 'bg-[#27272B] border-[#35353B] text-[#D4D4D8]',
  custom: 'bg-[#27272B] border-[#35353B] text-[#D4D4D8]',
};

export function BrandBadgeIcon({
  brand,
  size = 'md',
}: {
  brand: BrandKind;
  size?: 'sm' | 'md';
}) {
  const boxClass = size === 'sm' ? 'w-7 h-7 rounded-md' : 'w-9 h-9 rounded-lg';
  const styleClass = BRAND_STYLES[brand] ?? BRAND_STYLES.custom;

  const renderGlyph = () => {
    switch (brand) {
      case 'github':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
          </svg>
        );
      case 'slack':
        return (
          <svg viewBox="0 0 24 24" className="w-5 h-5" aria-hidden="true">
            <path fill="#E01E5A" d="M6 15a2 2 0 1 1-2-2h2v2zm1 0a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0v-5z" />
            <path fill="#36C5F0" d="M9 6a2 2 0 1 1 2-2v2H9zm0 1a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4h5z" />
            <path fill="#2EB67D" d="M18 9a2 2 0 1 1 2 2h-2V9zm-1 0a2 2 0 0 1-4 0V4a2 2 0 0 1 4 0v5z" />
            <path fill="#ECB22E" d="M15 18a2 2 0 1 1-2 2v-2h2zm0-1a2 2 0 0 1 0-4h5a2 2 0 0 1 0 4h-5z" />
          </svg>
        );
      case 'tavily':
        return (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4 h-4">
            <circle cx="11" cy="11" r="6" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
        );
      case 'linear':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
            <path d="M3.2 13.7a9 9 0 0 0 7.1 7.1L3.2 13.7zm-.6-2.5 10.2 10.2a9 9 0 0 0 1.9-.6L3.2 9.3a9 9 0 0 0-.6 1.9zm1.7-4 12.5 12.5a9 9 0 0 0 1.3-1.2L5.5 5.9a9 9 0 0 0-1.2 1.3zM7.6 4.3l12.1 12.1A9 9 0 0 0 7.6 4.3z" />
          </svg>
        );
      case 'notion':
        return 'N';
      case 'supabase':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
            <path d="M13.5 3L5 14h6.5L10.5 21L19 10h-6.5L13.5 3z" />
          </svg>
        );
      case 'sentry':
        return (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-4 h-4">
            <path d="M12 4l8 14H4L12 4z" strokeLinejoin="round" />
          </svg>
        );
      case 'webflow':
        return 'W';
      case 'ordinal':
      case 'datadog':
        return <Box className="w-4 h-4" strokeWidth={1.6} />;
      default:
        return <Cpu className="w-4 h-4" strokeWidth={1.6} />;
    }
  };

  return (
    <span className={`${boxClass} border flex items-center justify-center shrink-0 ${styleClass}`}>
      {renderGlyph()}
    </span>
  );
}

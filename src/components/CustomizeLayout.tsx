import type { ReactNode } from 'react';
import { Box, Puzzle, Server } from 'lucide-react';

interface CustomizeLayoutProps {
  activeTab: 'skills' | 'mcp';
  onSelectTab: (tab: 'skills' | 'mcp') => void;
  runtimeTarget: string;
  children: ReactNode;
}

export function CustomizeLayout({
  activeTab,
  onSelectTab,
  runtimeTarget,
  children,
}: CustomizeLayoutProps) {
  const syncLabel = runtimeTarget.includes('Remote')
    ? 'Remote backend (http://localhost:3020)'
    : runtimeTarget.includes('Cloud')
      ? 'Cloud Sandbox (wss://sandbox.openhands.dev)'
      : 'Local backend (http://localhost:3020)';

  const tabClass = (tab: 'skills' | 'mcp') =>
    `w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13px] font-medium transition-colors ${
      activeTab === tab
        ? 'bg-[#26262A] text-[#F4F4F5]'
        : 'text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#1E1E22]'
    }`;

  return (
    <div className="flex-1 h-full flex overflow-hidden">
      <aside className="hidden md:flex w-[216px] shrink-0 py-7 px-4 flex-col">
        <span className="px-2.5 text-[12.5px] font-medium text-[#EDEDEF] mb-3">
          Customize:
        </span>

        <nav className="flex flex-col gap-1" aria-label="Customize sections">
          <button type="button" onClick={() => onSelectTab('skills')} className={tabClass('skills')}>
            <Box className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span>Skills</span>
          </button>

          <button type="button" onClick={() => onSelectTab('mcp')} className={tabClass('mcp')}>
            <Server className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span>MCP Servers</span>
          </button>

          <div className="w-full h-9 px-2.5 rounded-lg flex items-center justify-between text-[13px] text-[#71717A] cursor-not-allowed">
            <span className="inline-flex items-center gap-2.5">
              <Puzzle className="w-4 h-4 shrink-0" strokeWidth={1.6} />
              <span>Plugins</span>
            </span>
            <span className="px-2 py-0.5 rounded-full border border-[#323238] bg-[#1E1E22] text-[10px] text-[#8A8A93]">
              Coming Soon
            </span>
          </div>
        </nav>

        <p className="px-2.5 mt-5 text-[11px] leading-relaxed text-[#71717A]">
          These settings are synced from {syncLabel}
        </p>
      </aside>

      <div className="flex-1 h-full flex flex-col min-w-0 overflow-hidden">
        <div className="md:hidden px-6 pt-4 flex items-center gap-2">
          {(['skills', 'mcp'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => onSelectTab(tab)}
              className={`px-3 py-1.5 rounded-lg text-[12.5px] font-medium ${
                activeTab === tab
                  ? 'bg-[#26262A] text-[#F4F4F5]'
                  : 'text-[#9A9AA1] bg-[#1C1C1F]'
              }`}
            >
              {tab === 'skills' ? 'Skills' : 'MCP Servers'}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 md:px-8 py-7">{children}</div>
      </div>
    </div>
  );
}

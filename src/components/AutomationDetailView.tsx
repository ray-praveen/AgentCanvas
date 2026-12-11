import { type ReactNode, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  ChevronRight,
  Clock,
  FolderGit2,
  MoreVertical,
  Play,
  Puzzle,
  RefreshCw,
  Settings,
  Sparkles,
  Terminal,
  XCircle,
} from 'lucide-react';
import type { AutomationItem } from '../types/workspace';

interface AutomationDetailViewProps {
  automation: AutomationItem;
  onBack: () => void;
  onRunNow: (id: string) => void;
  onToggleActive: (id: string) => void;
  onDelete: (id: string) => void;
}

function DetailCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl bg-[#1A1A1D] border border-[#2B2B30] overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#27272C] flex items-center gap-2 text-[12.5px] font-medium text-[#D4D4D8]">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </section>
  );
}

export function AutomationDetailView({
  automation,
  onBack,
  onRunNow,
  onToggleActive,
  onDelete,
}: AutomationDetailViewProps) {
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [runningFlash, setRunningFlash] = useState(false);

  const handleRun = () => {
    onRunNow(automation.id);
    setRunningFlash(true);
    setTimeout(() => setRunningFlash(false), 1200);
  };

  return (
    <div className="flex-1 h-full overflow-y-auto px-8 py-6">
      <div className="max-w-[780px] mx-auto flex flex-col gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-[12.5px] text-[#9A9AA1] hover:text-[#F4F4F5] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.7} />
            <span>Back to Automations</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pb-1">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">
              {automation.title}
            </h1>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                automation.active
                  ? 'border-emerald-700/60 bg-emerald-950/40 text-emerald-400'
                  : 'border-[#3A3A40] bg-[#242428] text-[#9A9AA1]'
              }`}
            >
              {automation.active ? 'Active' : 'Inactive'}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleRun}
              className="h-8 px-3 rounded-lg bg-[#202024] border border-[#34343A] text-[12.5px] font-medium text-[#F4F4F5] inline-flex items-center gap-1.5 hover:bg-[#2A2A30] transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{runningFlash ? 'Triggered' : 'Run now'}</span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={automation.active}
              aria-label="Toggle automation active state"
              onClick={() => onToggleActive(automation.id)}
              className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                automation.active ? 'bg-[#F4F4F5] justify-end' : 'bg-[#323238] justify-start'
              }`}
            >
              <span
                className={`w-4 h-4 rounded-full transition-colors ${
                  automation.active ? 'bg-[#141416]' : 'bg-[#9A9AA1]'
                }`}
              />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Automation actions"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#242428]"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-8 w-40 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-20">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleActive(automation.id);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#2E2E34]"
                  >
                    {automation.active ? 'Disable automation' : 'Enable automation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(automation.id);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-red-400 hover:bg-[#2E2E34]"
                  >
                    Delete automation
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <DetailCard icon={<Terminal className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />} title="Prompt">
          <div className="p-4 text-[13px] leading-relaxed text-[#E4E4E7]">
            {automation.prompt}
          </div>
        </DetailCard>

        <DetailCard icon={<Settings className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />} title="Configuration">
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-8">
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                <FolderGit2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                Repositories
              </span>
              <div className="flex items-center gap-2 text-[13px] text-[#F4F4F5]">
                <span>{automation.repo}</span>
                <span className="px-2 py-0.5 rounded bg-[#26262B] border border-[#34343B] font-mono text-[11px] text-[#A1A1AA]">
                  {automation.branch}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.6} />
                Trigger
              </span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.trigger}</span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                <Clock className="w-3.5 h-3.5" strokeWidth={1.6} />
                Schedule
              </span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.scheduleDetail}</span>
            </div>

            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                <Sparkles className="w-3.5 h-3.5" strokeWidth={1.6} />
                LLM profile
              </span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.llmProfile}</span>
            </div>

            <div className="flex flex-col gap-1 sm:col-span-2">
              <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                <Bell className="w-3.5 h-3.5" strokeWidth={1.6} />
                Notification
              </span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.notification}</span>
            </div>
          </div>
        </DetailCard>

        <DetailCard icon={<Puzzle className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />} title="Plugins">
          <div className="p-4 flex flex-wrap items-center gap-2">
            {automation.plugins.map((plugin) => (
              <span
                key={plugin}
                className="px-3 py-1 rounded-full bg-[#242428] border border-[#34343B] text-[12px] text-[#E4E4E7]"
              >
                {plugin}
              </span>
            ))}
          </div>
        </DetailCard>

        <DetailCard icon={<RefreshCw className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />} title="Activity">
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] text-[#8A8A93]">Created</span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.createdAt}</span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[11.5px] text-[#8A8A93]">Last run</span>
              <span className="text-[13px] text-[#F4F4F5]">{automation.lastRun}</span>
            </div>
          </div>
        </DetailCard>

        <DetailCard icon={<RefreshCw className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />} title="Activity Log">
          <div className="divide-y divide-[#27272C]">
            {automation.activityLog.map((entry) => {
              const isExpanded = expandedLogId === entry.id;
              return (
                <div key={entry.id} className="px-4 py-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[13px] text-[#E4E4E7]">{entry.timestampLabel}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(isExpanded ? null : entry.id)}
                        aria-label="Inspect execution log"
                        className="w-6 h-6 rounded border border-[#323238] bg-[#222226] flex items-center justify-center text-[#9A9AA1] hover:text-[#F4F4F5]"
                      >
                        <ChevronRight
                          className={`w-3.5 h-3.5 transition-transform ${
                            isExpanded ? 'rotate-90' : ''
                          }`}
                        />
                      </button>

                      {entry.status === 'Successful' ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-emerald-700/60 bg-emerald-950/40 text-emerald-400 text-[11.5px] font-medium">
                          <CheckCircle2 className="w-3 h-3" strokeWidth={1.8} />
                          <span>Successful</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-red-800/60 bg-red-950/40 text-red-400 text-[11.5px] font-medium">
                          <XCircle className="w-3 h-3" strokeWidth={1.8} />
                          <span>Failed</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="rounded-lg bg-[#141416] border border-[#28282E] p-3 flex flex-col gap-2">
                      <div className="flex items-center justify-between text-[11.5px] text-[#9A9AA1]">
                        <span>{entry.summary}</span>
                        <span className="font-mono tabular-nums">{entry.duration}</span>
                      </div>
                      <pre className="font-mono text-[11px] text-[#D4D4D8] leading-relaxed overflow-x-auto">
                        {entry.logs.join('\n')}
                      </pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </DetailCard>
      </div>
    </div>
  );
}

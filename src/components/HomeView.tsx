import { useState } from 'react';
import { ArrowUp, ChevronDown, Folder, Plus, Sparkles } from 'lucide-react';

interface HomeViewProps {
  selectedWorkspace: string;
  selectedModel: string;
  onChangeModel: (model: string) => void;
  onSubmitPrompt: (prompt: string) => void;
  onOpenWorkspaceModal: () => void;
  isSubmitting: boolean;
}

const MODEL_OPTIONS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', menuLabel: 'gemini-3.8-flash (Default)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Lite', menuLabel: 'gemini-3.5-flash-lite (Fast)' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash', menuLabel: 'gemini-3-flash-preview' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro', menuLabel: 'gemini-3.1-pro-preview (Pro)' },
];

const COMPANION_STARTERS = [
  'Audit my repository auth and suggest security improvements',
  'Design a scalable REST API rate limiter with Redis',
  'Review TypeScript architecture and propose performance wins',
];

export function HomeView({
  selectedWorkspace,
  selectedModel,
  onChangeModel,
  onSubmitPrompt,
  onOpenWorkspaceModal,
  isSubmitting,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState('');
  const [modelOpen, setModelOpen] = useState(false);

  const handleSubmit = () => {
    const trimmed = prompt.trim();
    if (!trimmed || isSubmitting) return;
    onSubmitPrompt(trimmed);
    setPrompt('');
  };

  const activeModelLabel =
    MODEL_OPTIONS.find((m) => m.id === selectedModel)?.label ?? 'Gemini 3.8 Flash';

  return (
    <div className="flex-1 h-full flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-[620px] flex flex-col items-center">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1E1E23] border border-[#2D2D35] text-[11.5px] text-[#D4D4D8] mb-3">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          <span>CanvixAI Companion · Powered by Gemini</span>
        </span>
        <h1 className="font-display text-[28px] font-semibold tracking-tight text-[#F4F4F5] mb-6 text-center">
          Let&apos;s Start Building!
        </h1>

        <div className="w-full rounded-2xl bg-[#202023] border border-[#2D2D32] p-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.3)]">
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Ask CanvixAI Companion anything or describe what to build..."
            className="w-full bg-transparent text-[14px] text-[#EDEDEF] placeholder-[#8A8A93] resize-none focus:outline-none leading-relaxed"
          />

          <div className="flex items-center justify-between pt-2">
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenWorkspaceModal}
                aria-label="Attach workspace context"
                title="Attach workspace"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#2A2A2F] transition-colors"
              >
                <Plus className="w-4 h-4" strokeWidth={1.7} />
              </button>

              <button
                type="button"
                onClick={() => setModelOpen((o) => !o)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12.5px] text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#2A2A2F] transition-colors"
              >
                <span>{activeModelLabel}</span>
                <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              {modelOpen && (
                <div className="absolute left-8 top-8 w-56 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-30">
                  {MODEL_OPTIONS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onChangeModel(m.id);
                        setModelOpen(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left text-[12.5px] hover:bg-[#2D2D33] ${
                        selectedModel === m.id
                          ? 'text-[#F4F4F5] font-medium'
                          : 'text-[#A1A1AA]'
                      }`}
                    >
                      {m.menuLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={!prompt.trim() || isSubmitting}
              aria-label="Send prompt"
              className="w-8 h-8 rounded-full border border-[#3D3D43] bg-[#27272B] text-[#E4E4E7] flex items-center justify-center hover:bg-[#323238] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <ArrowUp className="w-4 h-4" strokeWidth={1.7} />
            </button>
          </div>
        </div>

        <div className="w-full mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onOpenWorkspaceModal}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#1E1E21] border border-[#2E2E33] text-[12.5px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:border-[#3E3E45] transition-colors"
          >
            <Folder className="w-3.5 h-3.5 text-[#9A9AA1]" strokeWidth={1.6} />
            <span>Open Workspace</span>
            {selectedWorkspace && (
              <span className="text-[#71717A] font-mono text-[11px]">{selectedWorkspace}</span>
            )}
          </button>
        </div>

        <div className="w-full mt-5 flex flex-wrap gap-2">
          {COMPANION_STARTERS.map((starter) => (
            <button
              key={starter}
              type="button"
              onClick={() => onSubmitPrompt(starter)}
              disabled={isSubmitting}
              className="px-3 py-1.5 rounded-xl bg-[#1B1B1F] border border-[#2A2A30] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#3A3A42] transition-colors text-left"
            >
              {starter}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

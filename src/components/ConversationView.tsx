import { useEffect, useState } from 'react';
import {
  Archive,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  FileCode2,
  Lightbulb,
  MoreVertical,
  PanelRight,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatTurn, Conversation } from '../types/workspace';

interface ConversationViewProps {
  conversation: Conversation;
  onSendMessage: (conversationId: string, text: string) => void;
  onContinueAction: (conversationId: string, turnId: string) => void;
  onCancelAction: (conversationId: string, turnId: string) => void;
  onChangeProfile: (conversationId: string, profile: string) => void;
  onChangeModel: (conversationId: string, model: string) => void;
  onToggleArchive: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  isStreaming: boolean;
  errorMessage: string | null;
}

const PROFILE_OPTIONS = ['Fast iteration', 'Careful review', 'Full autonomy'];
const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Lite' },
  { id: 'gemini-3-flash-preview', label: 'Gemini 3 Flash' },
  { id: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro' },
];

function renderInlineFormatting(text: string) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 mx-0.5 rounded bg-[#27272C] border border-[#34343B] font-mono text-[12px] text-[#F4F4F5]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F4F4F5]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function RichMarkdownContent({ content }: { content: string }) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="flex flex-col gap-2.5 text-[13.5px] leading-6 text-[#E4E4E7]">
      {blocks.map((block, bIdx) => {
        if (block.startsWith('```') && block.endsWith('```')) {
          const inner = block.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\n/, '');
          return (
            <pre
              key={bIdx}
              className="p-3.5 rounded-xl bg-[#141416] border border-[#2B2B32] font-mono text-[12px] leading-relaxed text-[#D4D4D8] overflow-x-auto"
            >
              <code>{inner.trim()}</code>
            </pre>
          );
        }

        const lines = block.split('\n');
        return lines.map((line, lIdx) => {
          const trimmed = line.trim();
          if (!trimmed) return null;

          if (trimmed.startsWith('### ')) {
            return (
              <h4 key={`${bIdx}-${lIdx}`} className="font-display text-[14.5px] font-semibold text-[#F4F4F5] pt-1">
                {renderInlineFormatting(trimmed.slice(4))}
              </h4>
            );
          }
          if (trimmed.startsWith('## ')) {
            return (
              <h3 key={`${bIdx}-${lIdx}`} className="font-display text-[15.5px] font-semibold text-[#F4F4F5] pt-1">
                {renderInlineFormatting(trimmed.slice(3))}
              </h3>
            );
          }
          if (/^[-*]\s+/.test(trimmed)) {
            return (
              <div key={`${bIdx}-${lIdx}`} className="flex items-start gap-2 pl-2">
                <span className="text-[#8A8A93] mt-0.5">•</span>
                <span>{renderInlineFormatting(trimmed.replace(/^[-*]\s+/, ''))}</span>
              </div>
            );
          }
          const numMatch = /^(\d+\.)\s+(.*)$/.exec(trimmed);
          if (numMatch) {
            return (
              <div key={`${bIdx}-${lIdx}`} className="flex items-start gap-2 pl-2">
                <span className="font-mono text-[12px] text-[#9A9AA1] mt-0.5 shrink-0">
                  {numMatch[1]}
                </span>
                <span>{renderInlineFormatting(numMatch[2])}</span>
              </div>
            );
          }
          return <p key={`${bIdx}-${lIdx}`}>{renderInlineFormatting(trimmed)}</p>;
        });
      })}
    </div>
  );
}

function AssistantTurnBlock({
  turn,
  onContinue,
  onCancel,
  onSelectSuggestion,
}: {
  turn: ChatTurn;
  onContinue: () => void;
  onCancel: () => void;
  onSelectSuggestion: (prompt: string) => void;
}) {
  const [thinkingOpen, setThinkingOpen] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);

  const actions = turn.actions ?? [];
  const completedCount = actions.filter((a) => a.status === 'completed').length;

  return (
    <div className="flex flex-col gap-3.5 text-[13.5px] leading-relaxed text-[#E4E4E7]">
      {turn.thinking && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setThinkingOpen((o) => !o)}
            className="inline-flex items-center gap-2 text-[12.5px] text-[#9A9AA1] hover:text-[#EDEDEF] self-start transition-colors"
          >
            {thinkingOpen ? (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
            <Lightbulb className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Thinking</span>
            {turn.modelUsed && (
              <span className="px-1.5 py-0.5 rounded bg-[#222227] border border-[#303037] font-mono text-[10px] text-[#8A8A93]">
                {turn.modelUsed}
              </span>
            )}
          </button>
          {thinkingOpen && (
            <div className="ml-5 px-3 py-2 rounded-lg bg-[#1D1D20] border border-[#2A2A2F] text-[12.5px] text-[#9A9AA1]">
              {turn.thinking}
            </div>
          )}
        </div>
      )}

      {turn.statusText && <p className="text-[12.5px] text-[#9A9AA1]">{turn.statusText}</p>}

      {actions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => setActionsOpen((o) => !o)}
            className="inline-flex items-center gap-2 text-[12.5px] text-[#9A9AA1] hover:text-[#EDEDEF] self-start transition-colors tabular-nums"
          >
            {actionsOpen ? (
              <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            )}
            <span>
              {completedCount}/{actions.length} actions completed
            </span>
          </button>
          {actionsOpen && (
            <div className="ml-5 flex flex-col gap-1.5">
              {actions.map((act) => (
                <div
                  key={act.id}
                  className="px-3 py-2 rounded-lg bg-[#1D1D20] border border-[#2A2A2F] flex items-center justify-between gap-3 text-[12px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        act.status === 'completed'
                          ? 'bg-emerald-500'
                          : act.status === 'cancelled'
                            ? 'bg-red-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span className="font-mono text-[#F4F4F5]">{act.name}</span>
                    <span className="font-mono text-[#8A8A93] truncate">{act.target}</span>
                  </div>
                  <span className="text-[#9A9AA1] shrink-0">{act.output ?? act.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <RichMarkdownContent content={turn.content} />

      {turn.suggestions && turn.suggestions.length > 0 && (
        <div className="flex flex-col gap-2 pt-1">
          <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#8A8A93]">
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span>AI Companion Suggestions</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {turn.suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onSelectSuggestion(suggestion)}
                className="px-2.5 py-1 rounded-lg bg-[#1F1F24] border border-[#2F2F36] text-[12px] text-[#D4D4D8] hover:text-white hover:border-[#45454E] transition-colors text-left"
              >
                {suggestion}
              </button>
            ))}
          </div>
        </div>
      )}

      {turn.pendingConfirmation && turn.pendingConfirmation.status === 'awaiting' && (
        <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-[#E4E4E7]">
            {turn.pendingConfirmation.question}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-7 px-3 rounded-md bg-[#F4F4F5] text-[#141416] text-[12px] font-semibold inline-flex items-center gap-1.5 hover:bg-white transition-colors"
            >
              <span>Cancel</span>
              <span className="text-[10.5px] opacity-75 tracking-tight">⇧⌘⌫</span>
            </button>
            <button
              type="button"
              onClick={onContinue}
              className="h-7 px-3 rounded-md bg-[#232327] border border-[#3A3A40] text-[#F4F4F5] text-[12px] font-medium inline-flex items-center gap-1.5 hover:bg-[#2C2C32] transition-colors"
            >
              <span>Continue</span>
              <span className="text-[10.5px] text-[#8A8A93]">⌘↵</span>
            </button>
          </div>
        </div>
      )}

      {turn.pendingConfirmation && turn.pendingConfirmation.status === 'cancelled' && (
        <div className="px-3 py-2 rounded-lg bg-[#222226] border border-[#303036] text-[12.5px] text-[#9A9AA1]">
          Action cancelled. You can adjust instructions below or run another prompt.
        </div>
      )}
    </div>
  );
}

export function ConversationView({
  conversation,
  onSendMessage,
  onContinueAction,
  onCancelAction,
  onChangeProfile,
  onChangeModel,
  onToggleArchive,
  onDeleteConversation,
  isStreaming,
  errorMessage,
}: ConversationViewProps) {
  const [input, setInput] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);

  const awaitingTurn = conversation.turns.find(
    (t) => t.pendingConfirmation?.status === 'awaiting',
  );

  useEffect(() => {
    setSelectedFileIndex(0);
  }, [conversation.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!awaitingTurn) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        onContinueAction(conversation.id, awaitingTurn.id);
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key === 'Backspace') {
        e.preventDefault();
        onCancelAction(conversation.id, awaitingTurn.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [awaitingTurn, conversation.id, onContinueAction, onCancelAction]);

  const handleSend = () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    onSendMessage(conversation.id, trimmed);
    setInput('');
  };

  const activeFile = conversation.files[selectedFileIndex] ?? conversation.files[0];
  const activeModelLabel =
    GEMINI_MODELS.find((m) => m.id === conversation.model)?.label ?? conversation.model;

  return (
    <div className="flex-1 h-full flex min-w-0">
      <div className="flex-1 h-full flex flex-col min-w-0">
        <header className="h-12 px-5 flex items-center justify-between shrink-0">
          <div className="relative flex items-center gap-2 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                conversation.status === 'archived' ? 'bg-[#71717A]' : 'bg-emerald-500'
              }`}
            />
            <h2 className="text-[13.5px] font-medium text-[#EDEDEF] truncate">
              {conversation.title}
            </h2>
            <button
              type="button"
              onClick={() => setMoreMenuOpen((o) => !o)}
              aria-label="Conversation options"
              className="w-6 h-6 rounded flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#242428]"
            >
              <MoreVertical className="w-3.5 h-3.5" strokeWidth={1.6} />
            </button>

            {moreMenuOpen && (
              <div className="absolute left-0 top-9 w-44 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-30">
                <button
                  type="button"
                  onClick={() => {
                    onToggleArchive(conversation.id);
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-[#D4D4D8] hover:bg-[#2D2D33] flex items-center gap-2"
                >
                  <Archive className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>{conversation.status === 'archived' ? 'Unarchive' : 'Archive chat'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteConversation(conversation.id);
                    setMoreMenuOpen(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-[12.5px] text-red-400 hover:bg-[#2D2D33] flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Delete chat</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-label="Toggle workspace files panel"
            title="Workspace Files"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
              drawerOpen
                ? 'bg-[#26262A] text-[#F4F4F5]'
                : 'text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#222226]'
            }`}
          >
            <PanelRight className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="max-w-[720px] mx-auto flex flex-col gap-6">
            {conversation.turns.map((turn) =>
              turn.role === 'user' ? (
                <div
                  key={turn.id}
                  className="rounded-xl bg-[#242428] border border-[#2F2F35] px-4 py-3 text-[13.5px] leading-relaxed text-[#EDEDEF]"
                >
                  {turn.content}
                </div>
              ) : (
                <AssistantTurnBlock
                  key={turn.id}
                  turn={turn}
                  onContinue={() => onContinueAction(conversation.id, turn.id)}
                  onCancel={() => onCancelAction(conversation.id, turn.id)}
                  onSelectSuggestion={(s) => onSendMessage(conversation.id, s)}
                />
              ),
            )}

            {isStreaming && (
              <div className="flex items-center gap-2 text-[12.5px] text-[#9A9AA1]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>CanvixAI Companion is analyzing your request with Gemini...</span>
              </div>
            )}

            {errorMessage && (
              <div className="px-3.5 py-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-[12.5px] text-red-300">
                {errorMessage}
              </div>
            )}
          </div>
        </div>

        <div className="px-6 pb-5 pt-2 shrink-0">
          <div className="max-w-[720px] mx-auto rounded-2xl bg-[#202023] border border-[#2D2D32] p-3.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Ask CanvixAI Companion anything..."
              className="w-full bg-transparent text-[13.5px] text-[#EDEDEF] placeholder-[#8A8A93] resize-none focus:outline-none leading-relaxed"
            />

            <div className="flex items-center justify-between pt-2">
              <div className="relative flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Inspect repository files"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#2A2A2F]"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setModelOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#2A2A2F]"
                >
                  <span>{conversation.profile}</span>
                  <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setModelOpen((o) => !o);
                    setProfileOpen(false);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[#9A9AA1] hover:text-[#F4F4F5] hover:bg-[#2A2A2F]"
                >
                  <span>{activeModelLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>

                {profileOpen && (
                  <div className="absolute left-8 bottom-9 w-40 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-30">
                    {PROFILE_OPTIONS.map((prof) => (
                      <button
                        key={prof}
                        type="button"
                        onClick={() => {
                          onChangeProfile(conversation.id, prof);
                          setProfileOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between hover:bg-[#2D2D33] ${
                          conversation.profile === prof
                            ? 'text-[#F4F4F5] font-medium'
                            : 'text-[#A1A1AA]'
                        }`}
                      >
                        <span>{prof}</span>
                        {conversation.profile === prof && <Check className="w-3 h-3" />}
                      </button>
                    ))}
                  </div>
                )}

                {modelOpen && (
                  <div className="absolute left-36 bottom-9 w-48 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-30">
                    {GEMINI_MODELS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onChangeModel(conversation.id, m.id);
                          setModelOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between hover:bg-[#2D2D33] ${
                          conversation.model === m.id
                            ? 'text-[#F4F4F5] font-medium'
                            : 'text-[#A1A1AA]'
                        }`}
                      >
                        <span>{m.label}</span>
                        {conversation.model === m.id && <Check className="w-3 h-3" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                {awaitingTurn && (
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[#8A8A93]">
                    <span>User needed</span>
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleSend}
                  disabled={!input.trim() || isStreaming}
                  aria-label="Send message"
                  className="w-8 h-8 rounded-full border border-[#3D3D43] bg-[#27272B] text-[#E4E4E7] flex items-center justify-center hover:bg-[#323238] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                  <ArrowUp className="w-4 h-4" strokeWidth={1.7} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {drawerOpen && (
        <aside className="w-[320px] shrink-0 border-l border-[#242428] bg-[#141416] flex flex-col">
          <div className="h-12 px-4 border-b border-[#242428] flex items-center justify-between">
            <div className="flex flex-col">
              <span className="text-[12.5px] font-medium text-[#F4F4F5]">Workspace Context</span>
              <span className="text-[11px] font-mono text-[#71717A]">{conversation.workspace}</span>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close workspace panel"
              className="w-7 h-7 rounded flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#222226]"
            >
              <X className="w-4 h-4" strokeWidth={1.6} />
            </button>
          </div>

          <div className="p-3 flex flex-col gap-1 border-b border-[#242428]">
            {conversation.files.map((file, idx) => (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedFileIndex(idx)}
                className={`w-full px-2.5 py-1.5 rounded-md flex items-center justify-between text-left text-[12px] font-mono transition-colors ${
                  idx === selectedFileIndex
                    ? 'bg-[#26262A] text-[#F4F4F5]'
                    : 'text-[#A1A1AA] hover:bg-[#1E1E22]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <FileCode2 className="w-3.5 h-3.5 shrink-0 text-[#8A8A93]" strokeWidth={1.6} />
                  <span className="truncate">{file.path}</span>
                </span>
                {file.modified && <span className="text-[10px] text-amber-400 shrink-0">M</span>}
              </button>
            ))}
          </div>

          {activeFile && (
            <div className="p-3 flex-1 overflow-auto">
              <div className="text-[11px] font-mono text-[#8A8A93] mb-2">{activeFile.path}</div>
              <pre className="p-3 rounded-lg bg-[#1A1A1D] border border-[#2A2A2F] font-mono text-[11.5px] leading-relaxed text-[#D4D4D8] overflow-x-auto">
                <code>{activeFile.snippet}</code>
              </pre>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

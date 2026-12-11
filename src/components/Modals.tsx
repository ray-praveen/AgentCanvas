import { type ReactNode, useState } from 'react';
import { Check, Copy, Folder, X } from 'lucide-react';
import type { McpTransport, SkillItem } from '../types/workspace';
import { WORKSPACES } from '../data/mockWorkspace';

function ModalShell({
  ariaLabel,
  title,
  subtitle,
  maxWidth = 'max-w-md',
  onClose,
  children,
}: {
  ariaLabel: string;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
    >
      <div onClick={onClose} className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className={`relative w-full ${maxWidth} rounded-xl bg-[#1C1C20] border border-[#2E2E35] p-5 shadow-2xl flex flex-col gap-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-semibold text-[#F4F4F5]">{title}</h2>
            {subtitle && <p className="text-[12px] font-mono text-[#8A8A93]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#8A8A93] hover:text-white hover:bg-[#2A2A30]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function WorkspacePickerModal({
  isOpen,
  selectedWorkspace,
  onSelect,
  onClose,
}: {
  isOpen: boolean;
  selectedWorkspace: string;
  onSelect: (ws: string) => void;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <ModalShell ariaLabel="Open workspace" title="Select Repository Workspace" onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        {WORKSPACES.map((ws) => (
          <button
            key={ws}
            type="button"
            onClick={() => {
              onSelect(ws);
              onClose();
            }}
            className={`w-full px-3 py-2.5 rounded-lg border flex items-center justify-between text-[13px] transition-colors ${
              selectedWorkspace === ws
                ? 'bg-[#26262B] border-[#42424A] text-[#F4F4F5]'
                : 'bg-[#17171A] border-[#28282E] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-[#34343B]'
            }`}
          >
            <span className="inline-flex items-center gap-2.5 font-mono">
              <Folder className="w-4 h-4 text-[#8A8A93]" strokeWidth={1.6} />
              {ws}
            </span>
            {selectedWorkspace === ws && <Check className="w-4 h-4 text-emerald-400" />}
          </button>
        ))}
      </div>
    </ModalShell>
  );
}

export function SettingsModal({
  isOpen,
  runtimeTarget,
  onChangeRuntimeTarget,
  onClose,
}: {
  isOpen: boolean;
  runtimeTarget: string;
  onChangeRuntimeTarget: (target: string) => void;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <ModalShell ariaLabel="Workspace settings" title="Workspace Settings" onClose={onClose}>
      <div className="flex flex-col gap-2">
        <label className="text-[12px] text-[#9A9AA1]">Execution Runtime</label>
        <select
          value={runtimeTarget}
          onChange={(e) => onChangeRuntimeTarget(e.target.value)}
          className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
        >
          <option value="Local">Local (http://localhost:3020)</option>
          <option value="Remote (localhost:3020)">Remote (localhost:3020)</option>
          <option value="Cloud Sandbox">Cloud Sandbox</option>
        </select>
      </div>

      <div className="p-3 rounded-lg bg-[#141416] border border-[#28282E] text-[12px] text-[#9A9AA1]">
        AI agent chat routing is connected to{' '}
        <span className="font-mono text-[#E4E4E7]">gemini-4-hydrogen</span> via server-side API
        route.
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="h-8 px-4 rounded-lg bg-[#F4F4F5] text-[#141416] text-[12.5px] font-semibold hover:bg-white"
        >
          Done
        </button>
      </div>
    </ModalShell>
  );
}

export function AddAutomationModal({
  isOpen,
  onAdd,
  onClose,
}: {
  isOpen: boolean;
  onAdd: (payload: {
    title: string;
    repo: string;
    schedule: string;
    prompt: string;
    llmProfile: string;
  }) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [repo, setRepo] = useState(WORKSPACES[0]);
  const [schedule, setSchedule] = useState('Weekdays at 09:00');
  const [llmProfile, setLlmProfile] = useState('triage-fast');
  const [prompt, setPrompt] = useState('');

  if (!isOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !prompt.trim()) return;
    onAdd({ title: title.trim(), repo, schedule, prompt: prompt.trim(), llmProfile });
    setTitle('');
    setPrompt('');
    onClose();
  };

  return (
    <ModalShell
      ariaLabel="Add automation"
      title="Create Automation"
      maxWidth="max-w-lg"
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">Title</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Weekly Dependency Audit"
            className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Repository</label>
            <select
              value={repo}
              onChange={(e) => setRepo(e.target.value)}
              className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
            >
              {WORKSPACES.map((w) => (
                <option key={w} value={w}>
                  {w}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Schedule</label>
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">LLM Profile</label>
          <input
            value={llmProfile}
            onChange={(e) => setLlmProfile(e.target.value)}
            className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">Agent Prompt</label>
          <textarea
            required
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what the automation should inspect and summarize..."
            className="p-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] resize-none focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg bg-[#242428] border border-[#34343A] text-[12.5px] text-[#D4D4D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8 px-4 rounded-lg bg-[#F4F4F5] text-[#141416] text-[12.5px] font-semibold hover:bg-white"
          >
            Create Automation
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function SkillDetailModal({
  skill,
  onToggle,
  onClose,
}: {
  skill: SkillItem | null;
  onToggle: (id: string) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!skill) return null;

  const copyCurl = async () => {
    try {
      await navigator.clipboard.writeText(skill.installCurl);
    } catch {
      // Clipboard may be unavailable.
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <ModalShell
      ariaLabel={skill.name}
      title={skill.name}
      subtitle={skill.sourcePath}
      maxWidth="max-w-lg"
      onClose={onClose}
    >
      <p className="text-[13px] text-[#D4D4D8]">{skill.description}</p>

      <div className="flex flex-col gap-1.5">
        <span className="text-[11.5px] font-medium text-[#8A8A93]">Skill Prompt Directive</span>
        <div className="p-3 rounded-lg bg-[#141416] border border-[#28282E] text-[12.5px] text-[#E4E4E7] leading-relaxed">
          {skill.promptPreview}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-medium text-[#8A8A93]">Install Command</span>
          <button
            type="button"
            onClick={copyCurl}
            className="inline-flex items-center gap-1 text-[11.5px] text-[#D4D4D8] hover:text-white"
          >
            {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
        <pre className="p-3 rounded-lg bg-[#141416] border border-[#28282E] font-mono text-[11.5px] text-[#A1A1AA] overflow-x-auto">
          <code>{skill.installCurl}</code>
        </pre>
      </div>

      <div className="flex items-center justify-between pt-1">
        <span className="text-[12px] text-[#8A8A93]">
          Status: {skill.enabled ? 'Enabled in agent context' : 'Disabled'}
        </span>
        <button
          type="button"
          onClick={() => onToggle(skill.id)}
          className="h-8 px-4 rounded-lg bg-[#242428] border border-[#36363E] text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#2E2E35]"
        >
          {skill.enabled ? 'Disable Skill' : 'Enable Skill'}
        </button>
      </div>
    </ModalShell>
  );
}

export function AddSkillModal({
  isOpen,
  onAdd,
  onClose,
}: {
  isOpen: boolean;
  onAdd: (payload: {
    name: string;
    description: string;
    slashCommand: string;
    promptPreview: string;
  }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [slashCommand, setSlashCommand] = useState('');
  const [description, setDescription] = useState('');
  const [promptPreview, setPromptPreview] = useState('');

  if (!isOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) return;
    onAdd({
      name: name.trim().toLowerCase().replace(/\s+/g, '-'),
      slashCommand: slashCommand.trim() || `/${name.trim().toLowerCase()}`,
      description: description.trim(),
      promptPreview: promptPreview.trim() || description.trim(),
    });
    setName('');
    setSlashCommand('');
    setDescription('');
    setPromptPreview('');
    onClose();
  };

  return (
    <ModalShell ariaLabel="Add skill" title="Add Workspace Skill" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Skill Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. a11y-audit"
              className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Trigger Command</label>
            <input
              value={slashCommand}
              onChange={(e) => setSlashCommand(e.target.value)}
              placeholder="/a11y"
              className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] font-mono text-[#F4F4F5] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">Description</label>
          <input
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Check WCAG AA contrast and ARIA attributes..."
            className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">Prompt Instructions</label>
          <textarea
            rows={3}
            value={promptPreview}
            onChange={(e) => setPromptPreview(e.target.value)}
            placeholder="Instructions loaded into agent context when triggered..."
            className="p-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] resize-none focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg bg-[#242428] border border-[#34343A] text-[12.5px] text-[#D4D4D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8 px-4 rounded-lg bg-[#F4F4F5] text-[#141416] text-[12.5px] font-semibold hover:bg-white"
          >
            Add Skill
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function AddMcpServerModal({
  isOpen,
  onAdd,
  onClose,
}: {
  isOpen: boolean;
  onAdd: (payload: {
    name: string;
    transport: McpTransport;
    endpointOrCommand: string;
  }) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [transport, setTransport] = useState<McpTransport>('SSE');
  const [endpointOrCommand, setEndpointOrCommand] = useState('');

  if (!isOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !endpointOrCommand.trim()) return;
    onAdd({
      name: name.trim(),
      transport,
      endpointOrCommand: endpointOrCommand.trim(),
    });
    setName('');
    setEndpointOrCommand('');
    onClose();
  };

  return (
    <ModalShell ariaLabel="Add custom MCP server" title="Add Custom MCP Server" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2 flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Server Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. internal-postgres-mcp"
              className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] text-[#9A9AA1]">Transport</label>
            <select
              value={transport}
              onChange={(e) => setTransport(e.target.value as McpTransport)}
              className="h-9 px-2.5 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] text-[#F4F4F5] focus:outline-none"
            >
              <option value="SSE">SSE</option>
              <option value="STDIO">STDIO</option>
              <option value="HTTP">HTTP</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[12px] text-[#9A9AA1]">
            {transport === 'STDIO' ? 'Command' : 'Endpoint URL'}
          </label>
          <input
            required
            value={endpointOrCommand}
            onChange={(e) => setEndpointOrCommand(e.target.value)}
            placeholder={
              transport === 'STDIO'
                ? 'npx -y @modelcontextprotocol/server-postgres'
                : 'https://mcp.example.com/sse'
            }
            className="h-9 px-3 rounded-lg bg-[#141416] border border-[#2E2E35] text-[13px] font-mono text-[#F4F4F5] focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3.5 rounded-lg bg-[#242428] border border-[#34343A] text-[12.5px] text-[#D4D4D8]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-8 px-4 rounded-lg bg-[#F4F4F5] text-[#141416] text-[12.5px] font-semibold hover:bg-white"
          >
            Install Server
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

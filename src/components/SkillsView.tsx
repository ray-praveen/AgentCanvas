import { useMemo, useState } from 'react';
import { Box, Check, ChevronDown, Copy, Search } from 'lucide-react';
import type { SkillItem } from '../types/workspace';

interface SkillsViewProps {
  skills: SkillItem[];
  onToggleSkill: (id: string) => void;
  onInspectSkill: (skill: SkillItem) => void;
  onOpenAddSkill: () => void;
}

type SkillFilter = 'All' | 'Enabled' | 'Disabled' | 'Auto-discovery' | 'Trigger-based';

const FILTER_OPTIONS: SkillFilter[] = [
  'All',
  'Enabled',
  'Disabled',
  'Auto-discovery',
  'Trigger-based',
];

export function SkillsView({
  skills,
  onToggleSkill,
  onInspectSkill,
  onOpenAddSkill,
}: SkillsViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<SkillFilter>('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((s) => {
      if (filter === 'Enabled' && !s.enabled) return false;
      if (filter === 'Disabled' && s.enabled) return false;
      if (filter === 'Auto-discovery' && s.triggerType !== 'Auto-discovery') return false;
      if (filter === 'Trigger-based' && s.triggerType !== 'Trigger-based') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.slashCommand.toLowerCase().includes(q)
      );
    });
  }, [skills, search, filter]);

  const handleCopyPath = async (id: string, path: string) => {
    try {
      await navigator.clipboard.writeText(path);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1400);
  };

  return (
    <div className="max-w-[780px] flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5 max-w-[560px]">
          <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">Skills</h1>
          <p className="text-[12.5px] text-[#9A9AA1] leading-relaxed">
            Discover skills to add to your workspace. Open a card for prompts, curl, and install
            flows. Search from the sidebar to filter the list. Enable or disable default skills.
            Disabled skills will not be loaded into agent context.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddSkill}
          className="h-9 px-3.5 rounded-lg bg-[#202024] border border-[#34343A] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#29292F] transition-colors shrink-0"
        >
          Add skill
        </button>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.6}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search skills by name, description, or trigger"
            className="w-full h-9 pl-10 pr-3.5 rounded-lg bg-[#1B1B1E] border border-[#2C2C31] text-[13px] text-[#EDEDEF] placeholder-[#71717A] focus:outline-none focus:border-[#45454E]"
          />
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            className="h-9 px-3 rounded-lg bg-[#1B1B1E] border border-[#2C2C31] text-[12.5px] text-[#E4E4E7] inline-flex items-center gap-2 hover:border-[#3F3F47]"
          >
            <span>{filter}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#8A8A93]" />
          </button>
          {filterOpen && (
            <div className="absolute right-0 top-10 w-40 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-20">
              {FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setFilter(opt);
                    setFilterOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-[12px] hover:bg-[#2E2E34] ${
                    filter === opt ? 'text-[#F4F4F5] font-medium' : 'text-[#A1A1AA]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {filtered.map((skill) => (
          <div
            key={skill.id}
            onClick={() => onInspectSkill(skill)}
            className={`rounded-xl bg-[#1C1C1F] border p-4 flex flex-col justify-between gap-3.5 cursor-pointer transition-colors ${
              skill.enabled
                ? 'border-[#2B2B30] hover:border-[#3D3D44]'
                : 'border-[#242428] opacity-65 hover:opacity-90'
            }`}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-3 flex-1 min-w-0">
                  <span className="w-9 h-9 rounded-lg bg-[#232328] border border-[#323238] flex items-center justify-center text-[#D4D4D8] shrink-0">
                    <Box className="w-4 h-4" strokeWidth={1.6} />
                  </span>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[13.5px] font-semibold text-[#F4F4F5] truncate">
                      {skill.name}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#8A8A93] min-w-0">
                      <span className="truncate">{skill.sourcePath}</span>
                      <button
                        type="button"
                        aria-label={`Copy path for ${skill.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyPath(skill.id, skill.sourcePath);
                        }}
                        className="text-[#71717A] hover:text-[#E4E4E7] shrink-0"
                      >
                        {copiedId === skill.id ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  aria-label={skill.enabled ? `Disable ${skill.name}` : `Enable ${skill.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSkill(skill.id);
                  }}
                  className={`w-7 h-7 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    skill.enabled
                      ? 'border-[#E4E4E7] text-[#F4F4F5] bg-[#26262B] hover:bg-[#323238]'
                      : 'border-[#3A3A40] text-[#52525B] bg-transparent hover:border-[#71717A]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                </button>
              </div>

              <p className="text-[12.5px] text-[#9A9AA1] leading-relaxed">{skill.description}</p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]">
                {skill.triggerType}
              </span>
              {skill.version !== 'Always active' && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA] font-mono">
                  {skill.version}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA] font-mono">
                {skill.slashCommand}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

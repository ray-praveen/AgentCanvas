import { useMemo, useState } from 'react';
import {
  Clock,
  Folder,
  LayoutGrid,
  List,
  MoreVertical,
  Play,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import type { AutomationItem, WorkflowTemplate } from '../types/workspace';
import { BrandBadgeIcon } from './Icons';

interface AutomationsViewProps {
  automations: AutomationItem[];
  templates: WorkflowTemplate[];
  onSelectAutomation: (id: string) => void;
  onRunAutomation: (id: string) => void;
  onToggleActive: (id: string) => void;
  onDeleteAutomation: (id: string) => void;
  onOpenAddAutomation: () => void;
  onLaunchTemplate: (template: WorkflowTemplate) => void;
}

export function AutomationsView({
  automations,
  templates,
  onSelectAutomation,
  onRunAutomation,
  onToggleActive,
  onDeleteAutomation,
  onOpenAddAutomation,
  onLaunchTemplate,
}: AutomationsViewProps) {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [justRanId, setJustRanId] = useState<string | null>(null);

  const filteredAutomations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return automations;
    return automations.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.repo.toLowerCase().includes(q) ||
        a.llmProfile.toLowerCase().includes(q),
    );
  }, [automations, search]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q),
    );
  }, [templates, search]);

  const sections = [
    { label: 'Active', items: filteredAutomations.filter((a) => a.active) },
    { label: 'Inactive', items: filteredAutomations.filter((a) => !a.active) },
  ];

  const triggerRun = (id: string) => {
    onRunAutomation(id);
    setJustRanId(id);
    setTimeout(() => setJustRanId((cur) => (cur === id ? null : cur)), 1500);
  };

  const renderAutomationCard = (item: AutomationItem) => (
    <div
      key={item.id}
      onClick={() => onSelectAutomation(item.id)}
      className="relative rounded-xl bg-[#1C1C1F] border border-[#2B2B30] hover:border-[#3B3B42] p-4 flex flex-col justify-between gap-3.5 cursor-pointer transition-colors"
    >
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[14px] font-semibold text-[#F4F4F5] leading-snug">{item.title}</h3>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                triggerRun(item.id);
              }}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11.5px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-[#28282D] transition-colors"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{justRanId === item.id ? 'Running...' : 'Run now'}</span>
            </button>
            <div className="relative">
              <button
                type="button"
                aria-label={`More actions for ${item.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpenMenuId((cur) => (cur === item.id ? null : item.id));
                }}
                className="w-6 h-6 rounded flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#28282D]"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
              {openMenuId === item.id && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-7 w-40 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-20"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectAutomation(item.id);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#2E2E34]"
                  >
                    View details
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleActive(item.id);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-[#D4D4D8] hover:bg-[#2E2E34]"
                  >
                    {item.active ? 'Pause automation' : 'Activate automation'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteAutomation(item.id);
                      setOpenMenuId(null);
                    }}
                    className="w-full px-3 py-1.5 text-left text-[12px] text-red-400 hover:bg-[#2E2E34]"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <p className="text-[12.5px] text-[#9A9AA1] line-clamp-2 leading-relaxed">
          {item.description}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]">
          <Folder className="w-3 h-3" strokeWidth={1.6} />
          <span>{item.repo}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]">
          <Clock className="w-3 h-3" strokeWidth={1.6} />
          <span>{item.schedule}</span>
        </span>
        {item.extraTags && item.extraTags.length > 0 ? (
          item.extraTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]"
            >
              {tag}
            </span>
          ))
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]">
            <Sparkles className="w-3 h-3" strokeWidth={1.6} />
            <span>{item.llmProfile}</span>
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 h-full overflow-y-auto px-8 py-7">
      <div className="max-w-[920px] mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">
              Automations
            </h1>
            <p className="text-[13px] text-[#9A9AA1]">
              View active and inactive automations, search by metadata, and inspect read-only
              details.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddAutomation}
            className="h-9 px-3.5 rounded-lg bg-[#202024] border border-[#34343A] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#29292F] transition-colors shrink-0"
          >
            Add Automation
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
              placeholder="Search automations..."
              className="w-full h-9 pl-10 pr-3.5 rounded-lg bg-[#1B1B1E] border border-[#2C2C31] text-[13px] text-[#EDEDEF] placeholder-[#71717A] focus:outline-none focus:border-[#45454E]"
            />
          </div>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'grid' ? 'list' : 'grid'))}
            aria-label="Toggle grid or list view"
            className="w-9 h-9 rounded-lg bg-[#1B1B1E] border border-[#2C2C31] flex items-center justify-center text-[#9A9AA1] hover:text-[#F4F4F5] hover:border-[#3F3F47] transition-colors"
          >
            {viewMode === 'grid' ? (
              <LayoutGrid className="w-4 h-4" strokeWidth={1.6} />
            ) : (
              <List className="w-4 h-4" strokeWidth={1.6} />
            )}
          </button>
        </div>

        {sections.map((section) => (
          <section key={section.label} className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">{section.label}</h2>
              <span className="px-2 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                {section.items.length}
              </span>
            </div>
            <div
              className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 md:grid-cols-2 gap-3.5'
                  : 'flex flex-col gap-3'
              }
            >
              {section.items.map(renderAutomationCard)}
            </div>
          </section>
        ))}

        <section className="flex flex-col gap-3 pt-2">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                Start from a proven workflow
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] font-mono text-[#A1A1AA] tabular-nums">
                {filteredTemplates.length}
              </span>
            </div>
            <p className="text-[12.5px] text-[#8A8A93]">
              Each template bundles an agent prompt, an implementation sketch, and the MCPs needed
              to make it useful. Pick one to open a pre-filled conversation and finish the details
              with the agent.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredTemplates.map((tpl) => (
              <div
                key={tpl.id}
                onClick={() => onLaunchTemplate(tpl)}
                className="rounded-xl bg-[#1C1C1F] border border-[#2B2B30] hover:border-[#3B3B42] p-4 flex flex-col justify-between gap-3.5 cursor-pointer transition-colors"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <BrandBadgeIcon brand={tpl.brand} />
                      <div className="min-w-0">
                        <h3 className="text-[13.5px] font-semibold text-[#F4F4F5] truncate">
                          {tpl.title}
                        </h3>
                        <span className="text-[11.5px] text-[#8A8A93]">{tpl.category}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Use ${tpl.title} workflow`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onLaunchTemplate(tpl);
                      }}
                      className="w-7 h-7 rounded-full bg-[#252529] border border-[#34343A] flex items-center justify-center text-[#D4D4D8] hover:text-white hover:bg-[#303036] shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.7} />
                    </button>
                  </div>
                  <p className="text-[12.5px] text-[#9A9AA1] line-clamp-2 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#D4D4D8]">
                    {tpl.integrationName}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#242428] border border-[#323238] text-[11px] text-[#A1A1AA]">
                    {tpl.mcpRequiredText}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

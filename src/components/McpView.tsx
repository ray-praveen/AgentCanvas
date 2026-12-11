import { useMemo, useState } from 'react';
import { Check, ChevronDown, Plus, Puzzle, Search } from 'lucide-react';
import type { McpServerItem } from '../types/workspace';
import { BrandBadgeIcon } from './Icons';

interface McpViewProps {
  servers: McpServerItem[];
  onToggleInstall: (id: string) => void;
  onOpenAddCustomServer: () => void;
}

type McpFilter = 'All' | 'Installed' | 'Library' | 'SSE' | 'STDIO' | 'HTTP';

const FILTER_OPTIONS: McpFilter[] = ['All', 'Installed', 'Library', 'SSE', 'STDIO', 'HTTP'];

export function McpView({
  servers,
  onToggleInstall,
  onOpenAddCustomServer,
}: McpViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<McpFilter>('All');
  const [filterOpen, setFilterOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return servers.filter((srv) => {
      if (filter === 'Installed' && !srv.installed) return false;
      if (filter === 'Library' && srv.installed) return false;
      if ((filter === 'SSE' || filter === 'STDIO' || filter === 'HTTP') && srv.transport !== filter)
        return false;
      if (!q) return true;
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.description.toLowerCase().includes(q) ||
        srv.endpointOrCommand.toLowerCase().includes(q)
      );
    });
  }, [servers, search, filter]);

  const installedList = filtered.filter((s) => s.installed);
  const libraryList = filtered.filter((s) => !s.installed);

  return (
    <div className="max-w-[780px] flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5 max-w-[540px]">
          <h1 className="font-display text-[20px] font-semibold text-[#F4F4F5]">
            Model Context Protocol (MCP)
          </h1>
          <p className="text-[12.5px] text-[#9A9AA1] leading-relaxed">
            Add Model Context Protocol servers to expand what your agent can do. Click any server
            below to install it.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddCustomServer}
          className="h-9 px-3.5 rounded-lg bg-[#202024] border border-[#34343A] text-[13px] font-medium text-[#F4F4F5] hover:bg-[#29292F] transition-colors shrink-0"
        >
          Add custom server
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
            placeholder="Search MCP servers"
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
            <div className="absolute right-0 top-10 w-36 rounded-lg bg-[#232327] border border-[#34343A] shadow-xl py-1 z-20">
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

      {installedList.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-[13.5px] font-semibold text-[#F4F4F5]">Installed</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {installedList.map((srv) => (
              <div
                key={srv.id}
                onClick={() => onToggleInstall(srv.id)}
                className="rounded-xl bg-[#1C1C1F] border border-[#2B2B30] hover:border-[#3B3B42] p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-lg bg-[#232328] border border-[#323238] flex items-center justify-center text-[#D4D4D8] shrink-0">
                      <Puzzle className="w-4 h-4" strokeWidth={1.6} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                        {srv.name}
                      </h3>
                      <span className="text-[11px] text-[#8A8A93] font-mono">{srv.transport}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${srv.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleInstall(srv.id);
                    }}
                    className="w-7 h-7 rounded-full border border-[#E4E4E7] bg-[#26262B] flex items-center justify-center text-[#F4F4F5] hover:bg-[#34343B] shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2} />
                  </button>
                </div>

                <p className="text-[11.5px] font-mono text-[#71717A] truncate">
                  {srv.endpointOrCommand}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-[13.5px] font-semibold text-[#F4F4F5]">Library</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {libraryList.map((srv) => (
            <div
              key={srv.id}
              onClick={() => onToggleInstall(srv.id)}
              className="rounded-xl bg-[#1C1C1F] border border-[#2B2B30] hover:border-[#3B3B42] p-4 flex flex-col justify-between gap-3 cursor-pointer transition-colors"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandBadgeIcon brand={srv.brand} />
                  <div className="min-w-0">
                    <h3 className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                      {srv.name}
                    </h3>
                    <span className="text-[11px] text-[#8A8A93] font-mono">{srv.transport}</span>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Install ${srv.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleInstall(srv.id);
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#D4D4D8] hover:text-white hover:bg-[#2A2A30] shrink-0"
                >
                  <Plus className="w-4 h-4" strokeWidth={1.7} />
                </button>
              </div>

              <p className="text-[12px] text-[#9A9AA1] leading-relaxed">{srv.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

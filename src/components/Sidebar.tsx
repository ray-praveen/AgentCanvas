import { useState } from 'react';
import { UserButton, useClerk, useUser } from '@clerk/clerk-react';
import {
  Archive,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cog,
  CreditCard,
  FolderPlus,
  Layers,
  ListFilter,
  LogOut,
  Plus,
  Settings,
} from 'lucide-react';
import type { ActivePage, Conversation, PlanId } from '../types/workspace';
import type { LocalPreviewUser } from './AuthGate';
import { OpenHandsLogo } from './Icons';

interface SidebarProps {
  conversations: Conversation[];
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  runtimeTarget: string;
  onChangeRuntimeTarget: (target: string) => void;
  onOpenWorkspaceModal: () => void;
  onOpenSettingsModal: () => void;
  clerkEnabled: boolean;
  previewUser?: LocalPreviewUser | null;
  onPreviewSignOut?: () => void;
  currentPlanId: PlanId;
}

const RUNTIME_OPTIONS = ['Local', 'Remote (localhost:3020)', 'Cloud Sandbox'];

const PLAN_LABELS: Record<PlanId, string> = {
  starter: 'Starter',
  pro: 'Pro',
  team: 'Team',
};

function ClerkAccountRow({
  collapsed,
  currentPlanId,
  onOpenBilling,
}: {
  collapsed: boolean;
  currentPlanId: PlanId;
  onOpenBilling: () => void;
}) {
  const { user } = useUser();
  const { signOut } = useClerk();
  const displayName =
    user?.fullName || user?.firstName || user?.primaryEmailAddress?.emailAddress || 'Account';
  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <div className="border-t border-[#242428] px-2.5 py-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <UserButton
          appearance={{
            elements: {
              avatarBox: 'w-7 h-7',
            },
          }}
        />
        {!collapsed && (
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                {displayName}
              </span>
              <button
                type="button"
                onClick={onOpenBilling}
                className="px-1.5 py-0.5 rounded bg-[#242429] border border-[#34343B] text-[9.5px] font-medium text-[#D4D4D8] hover:text-white shrink-0"
              >
                {PLAN_LABELS[currentPlanId]}
              </button>
            </div>
            {email && <span className="text-[10.5px] text-[#71717A] truncate">{email}</span>}
          </div>
        )}
      </div>
      {!collapsed && (
        <button
          type="button"
          onClick={() => signOut({ redirectUrl: '/' })}
          aria-label="Sign out"
          title="Sign out"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#1E1E22] transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
      )}
    </div>
  );
}

function PreviewAccountRow({
  collapsed,
  user,
  onSignOut,
  currentPlanId,
  onOpenBilling,
}: {
  collapsed: boolean;
  user: LocalPreviewUser;
  onSignOut: () => void;
  currentPlanId: PlanId;
  onOpenBilling: () => void;
}) {
  const initial = (user.name.trim()[0] || user.email.trim()[0] || 'U').toUpperCase();

  return (
    <div className="border-t border-[#242428] px-2.5 py-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <span className="w-7 h-7 rounded-full bg-[#27272D] border border-[#3A3A42] flex items-center justify-center text-[11.5px] font-semibold text-[#F4F4F5] shrink-0">
          {initial}
        </span>
        {!collapsed && (
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] font-medium text-[#F4F4F5] truncate">
                {user.name}
              </span>
              <button
                type="button"
                onClick={onOpenBilling}
                className="px-1.5 py-0.5 rounded bg-[#242429] border border-[#34343B] text-[9.5px] font-medium text-[#D4D4D8] hover:text-white shrink-0"
              >
                {PLAN_LABELS[currentPlanId]}
              </button>
            </div>
            <span className="text-[10.5px] text-[#71717A] truncate">{user.email}</span>
          </div>
        )}
      </div>
      {!collapsed && (
        <button
          type="button"
          onClick={onSignOut}
          aria-label="Sign out"
          title="Sign out"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#1E1E22] transition-colors shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
      )}
    </div>
  );
}

export function Sidebar({
  conversations,
  activePage,
  onNavigate,
  runtimeTarget,
  onChangeRuntimeTarget,
  onOpenWorkspaceModal,
  onOpenSettingsModal,
  clerkEnabled,
  previewUser,
  onPreviewSignOut,
  currentPlanId,
}: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'archived'>('all');
  const [runtimeMenuOpen, setRuntimeMenuOpen] = useState(false);

  const visibleConversations = conversations.filter((conv) => {
    if (filterMode === 'active') return conv.status !== 'archived';
    if (filterMode === 'archived') return conv.status === 'archived';
    return true;
  });

  const cycleFilter = () => {
    setFilterMode((prev) => (prev === 'all' ? 'active' : prev === 'active' ? 'archived' : 'all'));
  };

  const isCustomize = activePage.type === 'skills' || activePage.type === 'mcp';
  const isAutomate =
    activePage.type === 'automations' || activePage.type === 'automation-detail';

  const navButtonClass = (active: boolean) =>
    `w-full h-9 px-2.5 rounded-lg flex items-center gap-2.5 text-[13.5px] font-medium transition-colors ${
      active
        ? 'bg-[#26262A] text-[#F4F4F5]'
        : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1E1E22]'
    }`;

  return (
    <aside
      className={`shrink-0 bg-[#141416] border-r border-[#242428] flex flex-col justify-between transition-[width] duration-200 select-none ${
        collapsed ? 'w-[60px]' : 'w-[244px]'
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* Brand Row */}
        <div className="h-12 px-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'home' })}
            className="inline-flex items-center gap-2 text-[#F4F4F5] hover:opacity-90 focus-visible:outline-none"
            title="Canvix AI Home"
          >
            <OpenHandsLogo className="w-6 h-6 text-[#F4F4F5]" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="w-7 h-7 rounded-md flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#222226] transition-colors"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" strokeWidth={1.6} />
            ) : (
              <ChevronLeft className="w-4 h-4" strokeWidth={1.6} />
            )}
          </button>
        </div>

        {/* Primary Navigation */}
        <nav className="px-2.5 flex flex-col gap-1 mt-1" aria-label="Workspace navigation">
          <button
            type="button"
            onClick={() => onNavigate({ type: 'home' })}
            className={navButtonClass(activePage.type === 'home')}
            title="New Chat"
          >
            <Plus className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            {!collapsed && <span className="truncate">New Chat</span>}
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ type: 'skills' })}
            className={navButtonClass(isCustomize)}
            title="Customize"
          >
            <Layers className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            {!collapsed && <span className="truncate">Customize</span>}
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ type: 'automations' })}
            className={navButtonClass(isAutomate)}
            title="Automate"
          >
            <Cog className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            {!collapsed && <span className="truncate">Automate</span>}
          </button>

          <button
            type="button"
            onClick={() => onNavigate({ type: 'billing' })}
            className={navButtonClass(activePage.type === 'billing')}
            title="Billing & Plans"
          >
            <CreditCard className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            {!collapsed && (
              <span className="flex-1 flex items-center justify-between truncate">
                <span>Billing &amp; Plans</span>
                <span className="px-1.5 py-0.5 rounded bg-[#222227] border border-[#32323A] text-[10px] text-[#A1A1AA]">
                  {PLAN_LABELS[currentPlanId]}
                </span>
              </span>
            )}
          </button>
        </nav>

        {/* Conversations List */}
        {!collapsed && (
          <div className="mt-5 flex flex-col min-h-0 flex-1">
            <div className="px-3.5 pb-2 flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-[#8A8A93]">
                Conversations{filterMode !== 'all' ? ` · ${filterMode}` : ''}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenWorkspaceModal}
                  aria-label="Open workspace"
                  title="Open Workspace"
                  className="w-6 h-6 rounded flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#222226]"
                >
                  <FolderPlus className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  onClick={cycleFilter}
                  aria-label="Filter conversations"
                  title={`Filter (${filterMode})`}
                  className="w-6 h-6 rounded flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#222226]"
                >
                  <ListFilter className="w-3.5 h-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            <div className="px-2 flex-1 overflow-y-auto flex flex-col gap-0.5">
              {visibleConversations.map((conv) => {
                const isSelected =
                  activePage.type === 'conversation' && activePage.conversationId === conv.id;
                const isArchived = conv.status === 'archived';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onNavigate({ type: 'conversation', conversationId: conv.id })}
                    className={`w-full h-8 px-2 rounded-lg flex items-center justify-between gap-2 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#26262A] text-[#F4F4F5]'
                        : isArchived
                          ? 'text-[#71717A] hover:bg-[#1E1E22] hover:text-[#A1A1AA]'
                          : 'text-[#D4D4D8] hover:bg-[#1E1E22] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isArchived ? (
                        <Archive className="w-3.5 h-3.5 text-[#71717A] shrink-0" strokeWidth={1.6} />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      )}
                      <span className="text-[12.5px] font-medium truncate">{conv.title}</span>
                    </div>
                    <span className="text-[11px] text-[#71717A] tabular-nums shrink-0">
                      {conv.relativeTime}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Environment Switcher, Settings & Account */}
      <div className="flex flex-col">
        <div className="relative border-t border-[#242428] px-2.5 py-2.5 flex items-center justify-between gap-2">
          {!collapsed ? (
            <>
              <button
                type="button"
                onClick={() => setRuntimeMenuOpen((o) => !o)}
                className="flex-1 h-8 px-2 rounded-lg flex items-center justify-between text-[12.5px] text-[#D4D4D8] hover:bg-[#1E1E22] transition-colors"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{runtimeTarget}</span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#8A8A93] shrink-0" />
              </button>
              <button
                type="button"
                onClick={onOpenSettingsModal}
                aria-label="Open workspace settings"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#1E1E22] transition-colors shrink-0"
              >
                <Settings className="w-4 h-4" strokeWidth={1.6} />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpenSettingsModal}
              aria-label="Open workspace settings"
              className="w-full h-8 rounded-lg flex items-center justify-center text-[#8A8A93] hover:text-[#F4F4F5] hover:bg-[#1E1E22]"
            >
              <Settings className="w-4 h-4" strokeWidth={1.6} />
            </button>
          )}

          {runtimeMenuOpen && !collapsed && (
            <div className="absolute bottom-12 left-2.5 right-10 rounded-lg bg-[#202024] border border-[#323238] shadow-xl py-1 z-30">
              {RUNTIME_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChangeRuntimeTarget(opt);
                    setRuntimeMenuOpen(false);
                  }}
                  className={`w-full px-3 py-1.5 text-left text-[12.5px] flex items-center gap-2 hover:bg-[#2A2A30] ${
                    runtimeTarget === opt ? 'text-[#F4F4F5] font-medium' : 'text-[#A1A1AA]'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span className="truncate">{opt}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {clerkEnabled ? (
          <ClerkAccountRow
            collapsed={collapsed}
            currentPlanId={currentPlanId}
            onOpenBilling={() => onNavigate({ type: 'billing' })}
          />
        ) : (
          previewUser &&
          onPreviewSignOut && (
            <PreviewAccountRow
              collapsed={collapsed}
              user={previewUser}
              onSignOut={onPreviewSignOut}
              currentPlanId={currentPlanId}
              onOpenBilling={() => onNavigate({ type: 'billing' })}
            />
          )
        )}
      </div>
    </aside>
  );
}

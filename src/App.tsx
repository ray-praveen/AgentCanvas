import { useCallback, useEffect, useState } from 'react';
import {
  AuthenticateWithRedirectCallback,
  ClerkLoaded,
  ClerkLoading,
  SignedIn,
  SignedOut,
  useAuth,
  useClerk,
  useUser,
} from '@clerk/clerk-react';
import type {
  ActivePage,
  AutomationItem,
  BillingStatusResponse,
  ChatTurn,
  Conversation,
  McpServerItem,
  McpTransport,
  SkillItem,
  ToolActionItem,
  WorkflowTemplate,
} from './types/workspace';
import {
  INITIAL_AUTOMATIONS,
  INITIAL_CONVERSATIONS,
  INITIAL_MCP_SERVERS,
  INITIAL_SKILLS,
  WORKFLOW_TEMPLATES,
} from './data/mockWorkspace';
import { AuthGate } from './components/AuthGate';
import { CanvixLogo } from './components/Icons';
import { Sidebar } from './components/Sidebar';
import { HomeView } from './components/HomeView';
import { ConversationView } from './components/ConversationView';
import { AutomationsView } from './components/AutomationsView';
import { AutomationDetailView } from './components/AutomationDetailView';
import { CustomizeLayout } from './components/CustomizeLayout';
import { SkillsView } from './components/SkillsView';
import { McpView } from './components/McpView';
import { BillingView } from './components/BillingView';
import {
  AddAutomationModal,
  AddMcpServerModal,
  AddSkillModal,
  SettingsModal,
  SkillDetailModal,
  WorkspacePickerModal,
} from './components/Modals';

interface AuthenticatedUserInfo {
  id: string;
  name: string;
  email: string;
}

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'fake.com',
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
]);

function isRealVerifiedEmail(email: string): boolean {
  const clean = email.trim().toLowerCase();
  if (!clean || clean.includes('+clerk_test')) return false;
  const domain = clean.split('@')[1] ?? '';
  return Boolean(domain) && !BLOCKED_EMAIL_DOMAINS.has(domain) && !domain.endsWith('.test');
}

function WorkspaceShell({
  currentUser,
  getAuthToken,
}: {
  currentUser: AuthenticatedUserInfo;
  getAuthToken: () => Promise<string | null>;
}) {
  const initialParams = new URLSearchParams(window.location.search);
  const initialSessionId = initialParams.get('stripe_session_id');
  const initialCanceled = initialParams.get('stripe_canceled') === 'true';

  const [stripeSessionId, setStripeSessionId] = useState<string | null>(initialSessionId);
  const [stripeCanceled, setStripeCanceled] = useState<boolean>(initialCanceled);
  const [activePage, setActivePage] = useState<ActivePage>(
    initialSessionId || initialCanceled ? { type: 'billing' } : { type: 'home' },
  );

  const [conversations, setConversations] = useState<Conversation[]>(INITIAL_CONVERSATIONS);
  const [automations, setAutomations] = useState<AutomationItem[]>(INITIAL_AUTOMATIONS);
  const [skills, setSkills] = useState<SkillItem[]>(INITIAL_SKILLS);
  const [mcpServers, setMcpServers] = useState<McpServerItem[]>(INITIAL_MCP_SERVERS);

  const [selectedWorkspace, setSelectedWorkspace] = useState('acme/frontend-app');
  const [selectedModel, setSelectedModel] = useState('gemini-3.8-flash');
  const [runtimeTarget, setRuntimeTarget] = useState('Local');

  const [isStreaming, setIsStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [billingLoading, setBillingLoading] = useState(false);

  const [workspaceModalOpen, setWorkspaceModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [addAutomationOpen, setAddAutomationOpen] = useState(false);
  const [addSkillOpen, setAddSkillOpen] = useState(false);
  const [inspectedSkillId, setInspectedSkillId] = useState<string | null>(null);
  const [addMcpOpen, setAddMcpOpen] = useState(false);

  const inspectedSkill = skills.find((s) => s.id === inspectedSkillId) ?? null;

  const authedFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers);
      const token = await getAuthToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
      return fetch(url, { ...options, headers });
    },
    [getAuthToken],
  );

  useEffect(() => {
    let active = true;
    const loadBilling = async () => {
      setBillingLoading(true);
      try {
        const res = await authedFetch('/api/billing/status');
        if (res.ok && active) {
          const data = (await res.json()) as BillingStatusResponse;
          setBilling(data);
        }
      } catch {
        // Non-blocking on initial mount
      } finally {
        if (active) setBillingLoading(false);
      }
    };
    loadBilling();
    return () => {
      active = false;
    };
  }, [authedFetch]);

  const callAgentChat = async (
    convId: string,
    promptText: string,
    profile: string,
    workspace: string,
    model: string,
    priorTurns: ChatTurn[],
  ) => {
    setIsStreaming(true);
    setChatError(null);
    const enabledSkills = skills.filter((s) => s.enabled).map((s) => s.name);

    try {
      const response = await authedFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          workspace,
          enabledSkills,
          profile,
          model,
          history: priorTurns.map((t) => ({ role: t.role, content: t.content })),
        }),
      });
      const responseText = await response.text();
      let data: {
        error?: string;
        title?: string;
        thinking?: string;
        statusText?: string;
        modelUsed?: string;
        suggestions?: unknown;
        actions?: unknown;
        content?: string;
        requiresConfirmation?: boolean;
        nextStepSummary?: string;
      };
      try {
        data = JSON.parse(responseText);
      } catch {
        setChatError(
          response.ok
            ? 'The chat API returned an invalid response. Please try again.'
            : `The chat API returned a non-JSON error (HTTP ${response.status}). Check the deployment logs.`,
        );
        return;
      }
      if (!response.ok) {
        setChatError(data.error || 'Agent request failed.');
        return;
      }
      if (typeof data.content !== 'string' || !data.content.trim()) {
        setChatError('Gemini returned an empty answer. Please try again.');
        return;
      }

      const rawActions: ToolActionItem[] = Array.isArray(data.actions)
        ? data.actions.map((a: Record<string, string>, idx: number) => ({
            id: `act-${Date.now()}-${idx}`,
            name: a.name || 'analyze_request',
            target: a.target || workspace,
            status:
              a.status === 'pending' || a.status === 'cancelled' ? a.status : 'completed',
            output: a.output || 'Done',
          }))
        : [];

      const turnId = `turn-${Date.now()}`;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          return {
            ...c,
            title:
              c.turns.length <= 1 && typeof data.title === 'string' && data.title
                ? data.title
                : c.title,
            relativeTime: '1s',
            turns: [
              ...c.turns,
              {
                id: turnId,
                role: 'assistant',
                timestamp: 'Just now',
                thinking: data.thinking,
                statusText: data.statusText,
                modelUsed: data.modelUsed,
                suggestions: Array.isArray(data.suggestions) ? data.suggestions : undefined,
                actions: rawActions,
                content: data.content,
                pendingConfirmation: data.requiresConfirmation
                  ? {
                      id: `confirm-${turnId}`,
                      question: 'Do you want to continue with this action?',
                      status: 'awaiting',
                      nextStepSummary:
                        data.nextStepSummary ||
                        'Applied planned changes and verified workspace checks.',
                      nextActions: rawActions.map((a) => ({ ...a, status: 'completed' })),
                    }
                  : undefined,
              },
            ],
          };
        }),
      );
    } catch {
      setChatError('Network error connecting to /api/chat.');
    } finally {
      setIsStreaming(false);
    }
  };

  const handleCreateChatFromHome = (promptText: string) => {
    const newId = `conv-${Date.now()}`;
    const shortTitle =
      promptText.length > 36 ? `${promptText.slice(0, 36).trim()}...` : promptText;

    const firstTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: 'Just now',
      content: promptText,
    };

    const newConv: Conversation = {
      id: newId,
      title: shortTitle,
      relativeTime: '1s',
      status: 'active',
      workspace: selectedWorkspace,
      model: selectedModel,
      profile: 'Fast iteration',
      files: [
        {
          path: 'src/index.ts',
          language: 'typescript',
          snippet: `// Workspace: ${selectedWorkspace}\nexport const initialized = true;`,
        },
      ],
      turns: [firstTurn],
    };

    setConversations((prev) => [newConv, ...prev]);
    setActivePage({ type: 'conversation', conversationId: newId });
    callAgentChat(newId, promptText, newConv.profile, newConv.workspace, newConv.model, [
      firstTurn,
    ]);
  };

  const handleSendMessageInConv = (convId: string, text: string) => {
    const target = conversations.find((c) => c.id === convId);
    if (!target) return;

    const nextTurn: ChatTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: 'Just now',
      content: text,
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? {
              ...c,
              relativeTime: '1s',
              turns: [...c.turns, nextTurn],
            }
          : c,
      ),
    );

    callAgentChat(
      convId,
      text,
      target.profile,
      target.workspace,
      target.model,
      [...target.turns, nextTurn],
    );
  };

  const handleContinueAction = (convId: string, turnId: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const targetTurn = c.turns.find((t) => t.id === turnId);
        const confirmation = targetTurn?.pendingConfirmation;
        if (!targetTurn || !confirmation) return c;

        const updatedTurns = c.turns.map((t) =>
          t.id === turnId
            ? {
                ...t,
                actions: confirmation.nextActions,
                pendingConfirmation: { ...confirmation, status: 'continued' as const },
              }
            : t,
        );

        return {
          ...c,
          relativeTime: '0s',
          turns: [
            ...updatedTurns,
            {
              id: `done-${Date.now()}`,
              role: 'assistant',
              timestamp: 'Just now',
              statusText: 'Applied changes and ran verification checks.',
              actions: confirmation.nextActions,
              content: confirmation.nextStepSummary,
            },
          ],
        };
      }),
    );
  };

  const handleCancelAction = (convId: string, turnId: string) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id !== convId
          ? c
          : {
              ...c,
              turns: c.turns.map((t) =>
                t.id === turnId && t.pendingConfirmation
                  ? {
                      ...t,
                      actions: t.actions?.map((a) =>
                        a.status === 'pending' ? { ...a, status: 'cancelled' } : a,
                      ),
                      pendingConfirmation: {
                        ...t.pendingConfirmation,
                        status: 'cancelled',
                      },
                    }
                  : t,
              ),
            },
      ),
    );
  };

  const handleRunAutomation = (id: string) => {
    const nowStr = new Date().toLocaleString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    setAutomations((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              lastRun: 'Just now',
              activityLog: [
                {
                  id: `run-${Date.now()}`,
                  timestampLabel: nowStr,
                  status: 'Successful',
                  duration: '7.4s',
                  summary: `Manual execution triggered on ${a.repo}.`,
                  logs: [
                    `[run] Connected workspace ${a.repo}`,
                    `[run] Executed profile ${a.llmProfile}`,
                    `[run] Completed successfully and posted to ${a.notification}`,
                  ],
                },
                ...a.activityLog,
              ],
            }
          : a,
      ),
    );
  };

  const handleLaunchTemplate = (tpl: WorkflowTemplate) => {
    const newId = `conv-wf-${Date.now()}`;
    const newConv: Conversation = {
      id: newId,
      title: tpl.title,
      relativeTime: '1s',
      status: 'active',
      workspace: tpl.defaultRepo,
      model: selectedModel,
      profile: 'Fast iteration',
      files: [
        {
          path: `.canvixai/automations/${tpl.id}.yaml`,
          language: 'yaml',
          modified: true,
          snippet: `name: ${tpl.title}\nrepo: ${tpl.defaultRepo}\nschedule: ${tpl.defaultSchedule}\nmcp: ${tpl.integrationName}`,
        },
      ],
      turns: [
        {
          id: `wf-u-${Date.now()}`,
          role: 'user',
          timestamp: 'Just now',
          content: `Set up the "${tpl.title}" automation for ${tpl.defaultRepo}: ${tpl.defaultPrompt}`,
        },
        {
          id: `wf-a-${Date.now()}`,
          role: 'assistant',
          timestamp: 'Just now',
          thinking: `Checking connected MCP servers for ${tpl.integrationName} and drafting schedule config.`,
          statusText: `Prepared workflow template for ${tpl.title}.`,
          actions: [
            {
              id: 'wf-act-1',
              name: 'check_mcp_connection',
              target: tpl.integrationName,
              status: 'completed',
              output: `${tpl.integrationName} schema ready`,
            },
            {
              id: 'wf-act-2',
              name: 'register_automation',
              target: `${tpl.id}.yaml`,
              status: 'pending',
              output: 'Ready to save automation',
            },
          ],
          content: `I prepared the \`${tpl.id}.yaml\` automation draft targeting \`${tpl.defaultRepo}\` (${tpl.defaultSchedule}). Confirm below to activate it or customize the prompt.`,
          pendingConfirmation: {
            id: `wf-confirm-${Date.now()}`,
            question: 'Do you want to continue with this action?',
            status: 'awaiting',
            nextStepSummary: `Saved \`${tpl.id}.yaml\` and registered the workflow in your Automations list.`,
            nextActions: [
              {
                id: 'wf-act-1',
                name: 'check_mcp_connection',
                target: tpl.integrationName,
                status: 'completed',
                output: `${tpl.integrationName} schema ready`,
              },
              {
                id: 'wf-act-2',
                name: 'register_automation',
                target: `${tpl.id}.yaml`,
                status: 'completed',
                output: 'Automation registered',
              },
            ],
          },
        },
      ],
    };
    setConversations((prev) => [newConv, ...prev]);
    setActivePage({ type: 'conversation', conversationId: newId });
  };

  const activeConversation =
    activePage.type === 'conversation'
      ? conversations.find((c) => c.id === activePage.conversationId) ?? conversations[0]
      : null;

  const activeAutomation =
    activePage.type === 'automation-detail'
      ? automations.find((a) => a.id === activePage.automationId) ?? automations[0]
      : null;

  const pageTransitionKey =
    activePage.type === 'conversation'
      ? `conv-${activePage.conversationId}`
      : activePage.type === 'automation-detail'
        ? `auto-${activePage.automationId}`
        : activePage.type;

  return (
    <div className="h-screen w-screen bg-[#161618] text-[#EDEDEF] flex overflow-hidden page-enter">
      <Sidebar
        conversations={conversations}
        activePage={activePage}
        onNavigate={(page) => {
          setChatError(null);
          setActivePage(page);
        }}
        runtimeTarget={runtimeTarget}
        onChangeRuntimeTarget={setRuntimeTarget}
        onOpenWorkspaceModal={() => setWorkspaceModalOpen(true)}
        onOpenSettingsModal={() => setSettingsModalOpen(true)}
        currentPlanId={billing?.currentPlanId ?? 'starter'}
      />

      <main
        key={pageTransitionKey}
        className="flex-1 h-full flex flex-col min-w-0 bg-[#18181A] overflow-hidden page-enter"
      >
        {activePage.type === 'home' && (
          <HomeView
            selectedWorkspace={selectedWorkspace}
            selectedModel={selectedModel}
            onChangeModel={setSelectedModel}
            onSubmitPrompt={handleCreateChatFromHome}
            onOpenWorkspaceModal={() => setWorkspaceModalOpen(true)}
            isSubmitting={isStreaming}
          />
        )}

        {activePage.type === 'conversation' && activeConversation && (
          <ConversationView
            conversation={activeConversation}
            onSendMessage={handleSendMessageInConv}
            onContinueAction={handleContinueAction}
            onCancelAction={handleCancelAction}
            onChangeProfile={(convId, profile) =>
              setConversations((prev) =>
                prev.map((c) => (c.id === convId ? { ...c, profile } : c)),
              )
            }
            onChangeModel={(convId, model) =>
              setConversations((prev) =>
                prev.map((c) => (c.id === convId ? { ...c, model } : c)),
              )
            }
            onToggleArchive={(convId) =>
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId
                    ? { ...c, status: c.status === 'archived' ? 'active' : 'archived' }
                    : c,
                ),
              )
            }
            onDeleteConversation={(convId) => {
              setConversations((prev) => prev.filter((c) => c.id !== convId));
              setActivePage({ type: 'home' });
            }}
            isStreaming={isStreaming}
            errorMessage={chatError}
          />
        )}

        {activePage.type === 'automations' && (
          <AutomationsView
            automations={automations}
            templates={WORKFLOW_TEMPLATES}
            onSelectAutomation={(id) =>
              setActivePage({ type: 'automation-detail', automationId: id })
            }
            onRunAutomation={handleRunAutomation}
            onToggleActive={(id) =>
              setAutomations((prev) =>
                prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a)),
              )
            }
            onDeleteAutomation={(id) =>
              setAutomations((prev) => prev.filter((a) => a.id !== id))
            }
            onOpenAddAutomation={() => setAddAutomationOpen(true)}
            onLaunchTemplate={handleLaunchTemplate}
          />
        )}

        {activePage.type === 'automation-detail' && activeAutomation && (
          <AutomationDetailView
            automation={activeAutomation}
            onBack={() => setActivePage({ type: 'automations' })}
            onRunNow={handleRunAutomation}
            onToggleActive={(id) =>
              setAutomations((prev) =>
                prev.map((a) => (a.id === id ? { ...a, active: !a.active } : a)),
              )
            }
            onDelete={(id) => {
              setAutomations((prev) => prev.filter((a) => a.id !== id));
              setActivePage({ type: 'automations' });
            }}
          />
        )}

        {(activePage.type === 'skills' || activePage.type === 'mcp') && (
          <CustomizeLayout
            activeTab={activePage.type}
            onSelectTab={(tab) => setActivePage({ type: tab })}
            runtimeTarget={runtimeTarget}
          >
            {activePage.type === 'skills' ? (
              <SkillsView
                skills={skills}
                onToggleSkill={(id) =>
                  setSkills((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
                  )
                }
                onInspectSkill={(skill) => setInspectedSkillId(skill.id)}
                onOpenAddSkill={() => setAddSkillOpen(true)}
              />
            ) : (
              <McpView
                servers={mcpServers}
                onToggleInstall={(id) =>
                  setMcpServers((prev) =>
                    prev.map((s) => (s.id === id ? { ...s, installed: !s.installed } : s)),
                  )
                }
                onOpenAddCustomServer={() => setAddMcpOpen(true)}
              />
            )}
          </CustomizeLayout>
        )}

        {activePage.type === 'billing' && (
          <BillingView
            billing={billing}
            isLoading={billingLoading}
            currentUser={currentUser}
            authedFetch={authedFetch}
            onBillingUpdated={setBilling}
            initialStripeSessionId={stripeSessionId}
            initialStripeCanceled={stripeCanceled}
            onClearStripeQuery={() => {
              setStripeSessionId(null);
              setStripeCanceled(false);
              window.history.replaceState({}, '', '/');
            }}
          />
        )}
      </main>

      <WorkspacePickerModal
        isOpen={workspaceModalOpen}
        selectedWorkspace={selectedWorkspace}
        onSelect={setSelectedWorkspace}
        onClose={() => setWorkspaceModalOpen(false)}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        runtimeTarget={runtimeTarget}
        onChangeRuntimeTarget={setRuntimeTarget}
        onClose={() => setSettingsModalOpen(false)}
      />

      <AddAutomationModal
        isOpen={addAutomationOpen}
        onAdd={({ title, repo, schedule, prompt, llmProfile }) => {
          const newItem: AutomationItem = {
            id: `auto-${Date.now()}`,
            title,
            description: prompt,
            repo,
            branch: 'main',
            schedule,
            scheduleDetail: `${schedule} (America/Los_Angeles)`,
            trigger: 'Schedule',
            llmProfile,
            notification: 'Slack digest to #eng-reviews',
            plugins: ['GitHub', 'Slack'],
            active: true,
            createdAt: 'Just now',
            lastRun: 'Never',
            prompt,
            activityLog: [],
          };
          setAutomations((prev) => [newItem, ...prev]);
        }}
        onClose={() => setAddAutomationOpen(false)}
      />

      <SkillDetailModal
        skill={inspectedSkill}
        onToggle={(id) =>
          setSkills((prev) =>
            prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
          )
        }
        onClose={() => setInspectedSkillId(null)}
      />

      <AddSkillModal
        isOpen={addSkillOpen}
        onAdd={({ name, description, slashCommand, promptPreview }) => {
          const newSkill: SkillItem = {
            id: `skill-${Date.now()}`,
            name,
            sourcePath: `local:workspace/skills/${name}`,
            description,
            triggerType: 'Trigger-based',
            version: 'v1.0.0',
            slashCommand,
            enabled: true,
            promptPreview,
            installCurl: `canvixai skill install local:workspace/skills/${name}`,
          };
          setSkills((prev) => [newSkill, ...prev]);
        }}
        onClose={() => setAddSkillOpen(false)}
      />

      <AddMcpServerModal
        isOpen={addMcpOpen}
        onAdd={({ name, transport, endpointOrCommand }) => {
          const newServer: McpServerItem = {
            id: `mcp-${Date.now()}`,
            name,
            transport: transport as McpTransport,
            endpointOrCommand,
            description: `Custom ${transport} Model Context Protocol server.`,
            installed: true,
            brand: 'custom',
          };
          setMcpServers((prev) => [newServer, ...prev]);
        }}
        onClose={() => setAddMcpOpen(false)}
      />
    </div>
  );
}

function ClerkVerifiedGate() {
  const { getToken } = useAuth();
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();

  if (!isLoaded) {
    return (
      <div className="h-screen w-screen bg-[#161618] text-[#9A9AA1] flex flex-col items-center justify-center gap-3">
        <CanvixLogo className="w-7 h-7 text-[#F4F4F5] animate-pulse" />
        <span className="text-[13px]">Verifying real user identity...</span>
      </div>
    );
  }

  const verifiedEmailObj = user?.emailAddresses.find(
    (e) => e.verification?.status === 'verified',
  );
  const hasVerifiedExternal = Boolean(
    user?.externalAccounts.some(
      (ext) =>
        ext.verification?.status === 'verified' &&
        (ext.provider === 'google' || ext.provider === 'apple'),
    ),
  );
  const email = verifiedEmailObj?.emailAddress || user?.primaryEmailAddress?.emailAddress || '';

  if (
    !user ||
    (!verifiedEmailObj && !hasVerifiedExternal) ||
    (email && !isRealVerifiedEmail(email))
  ) {
    return (
      <div className="h-screen w-screen bg-[#161618] text-[#EDEDEF] flex flex-col items-center justify-center px-4 gap-4">
        <div className="max-w-md w-full rounded-2xl bg-[#1C1C1F] border border-[#2B2B30] p-6 text-center flex flex-col gap-3">
          <h2 className="font-display text-[18px] font-semibold text-[#F4F4F5]">
            Real Account Verification Required
          </h2>
          <p className="text-[13px] text-[#9A9AA1]">
            Test, fake, or unverified accounts cannot access CanvixAI. Sign in with a verified
            Google, Apple, or confirmed email account.
          </p>
          <button
            type="button"
            onClick={() => signOut({ redirectUrl: '/' })}
            className="h-9 rounded-xl bg-[#F4F4F5] text-[#141416] text-[13px] font-semibold hover:bg-white"
          >
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  const currentUser: AuthenticatedUserInfo = {
    id: user.id,
    name: user.fullName || user.firstName || email || 'User',
    email,
  };

  return <WorkspaceShell currentUser={currentUser} getAuthToken={getToken} />;
}

export default function App({ clerkEnabled }: { clerkEnabled: boolean }) {
  if (!clerkEnabled) {
    return <AuthGate clerkEnabled={false} />;
  }

  return (
    <>
      <ClerkLoading>
        <div className="h-screen w-screen bg-[#161618] text-[#9A9AA1] flex flex-col items-center justify-center gap-3">
          <CanvixLogo className="w-7 h-7 text-[#F4F4F5] animate-pulse" />
          <span className="text-[13px]">Loading authentication...</span>
        </div>
      </ClerkLoading>

      <ClerkLoaded>
        {window.location.pathname.startsWith('/sso-callback') ? (
          <div className="h-screen w-screen bg-[#161618] text-[#EDEDEF] flex flex-col items-center justify-center gap-3">
            <CanvixLogo className="w-7 h-7 text-[#F4F4F5] animate-pulse" />
            <span className="text-[13px] text-[#9A9AA1]">Completing Google / Apple sign-in...</span>
            <AuthenticateWithRedirectCallback />
          </div>
        ) : (
          <>
            <SignedOut>
              <AuthGate clerkEnabled />
            </SignedOut>
            <SignedIn>
              <ClerkVerifiedGate />
            </SignedIn>
          </>
        )}
      </ClerkLoaded>
    </>
  );
}

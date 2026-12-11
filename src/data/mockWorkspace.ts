import type {
  AutomationItem,
  Conversation,
  McpServerItem,
  SkillItem,
  WorkflowTemplate,
} from '../types/workspace';

export const WORKSPACES = [
  'acme/frontend-app',
  'acme/backend-api',
  'acme/docs',
  'acme/realtime-service',
  'acme/incident-service',
];

export const INITIAL_CONVERSATIONS: Conversation[] = [
  {
    id: 'conv-auth',
    title: 'Authentication module refactor',
    relativeTime: '2s',
    status: 'active',
    workspace: 'acme/backend-api',
    model: 'gemini-4-hydrogen',
    profile: 'Fast iteration',
    files: [
      {
        path: 'src/auth/jwt.ts',
        language: 'typescript',
        modified: true,
        snippet: `export interface AccessTokenClaims {\n  sub: string;\n  jti: string;\n  exp: number;\n}\n\nexport const ACCESS_TTL_SECONDS = 900; // 15m`,
      },
      {
        path: 'src/auth/refresh.ts',
        language: 'typescript',
        modified: true,
        snippet: `export async function rotateRefreshToken(tokenId: string) {\n  await revokeTokenFamily(tokenId);\n  return issueRotatedPair();\n}`,
      },
      {
        path: 'src/routes/login.ts',
        language: 'typescript',
        snippet: `app.post('/api/login', verifyCredentials, issueSessionCookies);`,
      },
    ],
    turns: [
      {
        id: 't1',
        role: 'user',
        timestamp: 'Just now',
        content:
          'Refactor the authentication module to use short-lived JWT access tokens with refresh token rotation. Keep backward compatibility for existing API clients.',
      },
      {
        id: 't2',
        role: 'assistant',
        timestamp: '2s ago',
        thinking:
          'Inspecting existing auth handlers to locate token signing, TTL constants, and legacy bearer header middleware so we do not break API clients during rotation rollout.',
        statusText: 'Listing auth-related files in the repository.',
        actions: [
          {
            id: 'act-1',
            name: 'list_files',
            target: 'src/auth/',
            status: 'completed',
            output: 'Found jwt.ts, refresh.ts, middleware.ts',
          },
          {
            id: 'act-2',
            name: 'update_files',
            target: 'src/auth/jwt.ts & src/auth/refresh.ts',
            status: 'pending',
            output: 'Awaiting user confirmation before applying patch.',
          },
        ],
        content:
          "I found the core auth files. Next I'll update `jwt.ts` for 15-minute access tokens, add refresh rotation in `refresh.ts`, and wire the new flow through the login routes while preserving the legacy bearer header path.",
        pendingConfirmation: {
          id: 'confirm-auth-1',
          question: 'Do you want to continue with this action?',
          status: 'awaiting',
          nextStepSummary:
            'Updated `jwt.ts` to enforce a 900s access token TTL, implemented single-use refresh token rotation with family revocation in `refresh.ts`, and kept legacy `Authorization: Bearer` header compatibility in `src/routes/login.ts`. All 18 auth integration tests passed.',
          nextActions: [
            {
              id: 'act-1',
              name: 'list_files',
              target: 'src/auth/',
              status: 'completed',
              output: 'Found jwt.ts, refresh.ts, middleware.ts',
            },
            {
              id: 'act-2',
              name: 'update_files',
              target: 'src/auth/jwt.ts & src/auth/refresh.ts',
              status: 'completed',
              output: 'Applied 2 file patches · 18/18 tests passed',
            },
          ],
        },
      },
    ],
  },
  {
    id: 'conv-payment',
    title: 'Payment API integration',
    relativeTime: '6h',
    status: 'active',
    workspace: 'acme/backend-api',
    model: 'gemini-4-hydrogen',
    profile: 'Fast iteration',
    files: [
      {
        path: 'src/billing/webhooks.ts',
        language: 'typescript',
        modified: true,
        snippet: `export function verifyStripeSignature(rawBody: Buffer, sig: string) {\n  return stripe.webhooks.constructEvent(rawBody, sig, process.env.STRIPE_WEBHOOK_SECRET!);\n}`,
      },
    ],
    turns: [
      {
        id: 'p1',
        role: 'user',
        timestamp: '6h ago',
        content:
          'Add idempotent webhook processing for invoice.paid and customer.subscription.updated events.',
      },
      {
        id: 'p2',
        role: 'assistant',
        timestamp: '6h ago',
        thinking: 'Checking billing schema and webhook endpoint signature middleware.',
        statusText: 'Verified webhook signature handling and idempotency keys.',
        actions: [
          {
            id: 'p-act-1',
            name: 'read_file',
            target: 'src/billing/webhooks.ts',
            status: 'completed',
            output: 'Verified raw body buffer parser',
          },
          {
            id: 'p-act-2',
            name: 'run_tests',
            target: 'tests/billing/webhooks.spec.ts',
            status: 'completed',
            output: '12/12 webhook replay tests passed',
          },
        ],
        content:
          'Implemented idempotent event deduplication using `stripe_event_id` in `webhooks.ts` and verified replay safety across `invoice.paid` and subscription updates.',
      },
    ],
  },
  {
    id: 'conv-docs',
    title: 'Documentation site update',
    relativeTime: '18h',
    status: 'active',
    workspace: 'acme/docs',
    model: 'gemini-4-hydrogen',
    profile: 'Fast iteration',
    files: [
      {
        path: 'docs/api/webhooks.mdx',
        language: 'markdown',
        modified: true,
        snippet: `# Webhook Verification\n\nVerify the \`X-Signature-256\` header before acknowledging payloads.`,
      },
    ],
    turns: [
      {
        id: 'd1',
        role: 'user',
        timestamp: '18h ago',
        content: 'Update the API reference changelog with the new webhook retry headers.',
      },
      {
        id: 'd2',
        role: 'assistant',
        timestamp: '18h ago',
        thinking: 'Cross-referencing OpenAPI schema with docs/api/webhooks.mdx.',
        statusText: 'Synced MDX guide with v2.4 header definitions.',
        actions: [
          {
            id: 'd-act-1',
            name: 'update_file',
            target: 'docs/api/webhooks.mdx',
            status: 'completed',
            output: 'Added retry backoff table and curl snippet',
          },
        ],
        content:
          'Updated `docs/api/webhooks.mdx` with exponential backoff headers, status code examples, and updated curl verification samples.',
      },
    ],
  },
  {
    id: 'conv-mobile',
    title: 'Mobile onboarding flow',
    relativeTime: '1d',
    status: 'active',
    workspace: 'acme/frontend-app',
    model: 'gemini-4-hydrogen',
    profile: 'Fast iteration',
    files: [
      {
        path: 'src/screens/OnboardingWizard.tsx',
        language: 'tsx',
        modified: true,
        snippet: `export function OnboardingWizard() {\n  return <StepContainer steps={3} />;\n}`,
      },
    ],
    turns: [
      {
        id: 'm1',
        role: 'user',
        timestamp: '1d ago',
        content: 'Make the 3-step onboarding modal responsive down to 375px with 44px touch targets.',
      },
      {
        id: 'm2',
        role: 'assistant',
        timestamp: '1d ago',
        thinking: 'Auditing button min-height and horizontal flex wrapping in OnboardingWizard.tsx.',
        statusText: 'Adjusted spacing and touch targets.',
        actions: [
          {
            id: 'm-act-1',
            name: 'update_file',
            target: 'src/screens/OnboardingWizard.tsx',
            status: 'completed',
            output: 'Enforced min-h-[44px] on all step actions',
          },
        ],
        content:
          'Updated `OnboardingWizard.tsx` to stack action buttons cleanly on viewports under 640px while maintaining 44px minimum touch targets.',
      },
    ],
  },
  {
    id: 'conv-q3',
    title: 'Q3 platform migration',
    relativeTime: '10d',
    status: 'archived',
    workspace: 'acme/realtime-service',
    model: 'gemini-4-hydrogen',
    profile: 'Careful review',
    files: [
      {
        path: 'infra/migration-plan.md',
        language: 'markdown',
        snippet: `# Q3 Node 22 Runtime Upgrade\n\nZero-downtime blue/green rollout checklist.`,
      },
    ],
    turns: [
      {
        id: 'q1',
        role: 'user',
        timestamp: '10d ago',
        content: 'Draft the Node 22 upgrade checklist for realtime-service.',
      },
      {
        id: 'q2',
        role: 'assistant',
        timestamp: '10d ago',
        statusText: 'Completed migration checklist.',
        actions: [
          {
            id: 'q-act-1',
            name: 'write_file',
            target: 'infra/migration-plan.md',
            status: 'completed',
            output: 'Generated 4-phase rollout checklist',
          },
        ],
        content:
          'Created `infra/migration-plan.md` covering canary health probes, WebSocket drain windows, and rollback thresholds.',
      },
    ],
  },
];

export const INITIAL_AUTOMATIONS: AutomationItem[] = [
  {
    id: 'auto-pr-triage',
    title: 'PR Triage Digest',
    description:
      'Review newly opened pull requests in acme/frontend-app, identify risky changes, summarize likely impact, and prepare a concise digest with priority ordering for the engineering review channel.',
    repo: 'acme/frontend-app',
    branch: 'main',
    schedule: 'Weekdays at 09:00',
    scheduleDetail: 'Weekdays at 09:00 (America/Los_Angeles)',
    trigger: 'Schedule',
    llmProfile: 'triage-fast',
    notification: 'Slack digest to #eng-reviews',
    plugins: ['GitHub', 'Slack', 'Linear'],
    active: true,
    createdAt: 'Mar 4, 2026',
    lastRun: 'Just now',
    prompt:
      'Review newly opened pull requests in acme/frontend-app, identify risky changes, summarize likely impact, and prepare a concise digest with priority ordering for the engineering review channel.',
    activityLog: [
      {
        id: 'log-1',
        timestampLabel: 'Tuesday, June 2, 2026 at 9:00 AM',
        status: 'Successful',
        duration: '14.2s',
        summary: 'Triaged 6 open PRs; flagged #412 (auth cookie middleware) as high priority.',
        logs: [
          '[09:00:01] Connected to GitHub MCP (acme/frontend-app)',
          '[09:00:05] Fetched 6 pull requests opened in last 24h',
          '[09:00:11] Analyzed AST diff risk scores and test coverage',
          '[09:00:15] Posted priority digest to #eng-reviews via Slack MCP',
        ],
      },
      {
        id: 'log-2',
        timestampLabel: 'Monday, June 1, 2026 at 9:00 AM',
        status: 'Successful',
        duration: '11.8s',
        summary: 'Triaged 4 open PRs and linked 2 Linear tracking issues.',
        logs: [
          '[09:00:01] Connected to GitHub MCP (acme/frontend-app)',
          '[09:00:07] Fetched 4 pull requests',
          '[09:00:12] Digest delivered to #eng-reviews',
        ],
      },
      {
        id: 'log-3',
        timestampLabel: 'Sunday, May 31, 2026 at 9:00 AM',
        status: 'Failed',
        duration: '3.1s',
        summary: 'Slack MCP token rate-limit exceeded during channel post.',
        logs: [
          '[09:00:01] Connected to GitHub MCP (acme/frontend-app)',
          '[09:00:02] Fetched 1 pull request',
          '[09:00:04] ERROR: Slack MCP returned HTTP 429 Too Many Requests',
        ],
      },
      {
        id: 'log-4',
        timestampLabel: 'Saturday, May 30, 2026 at 9:00 AM',
        status: 'Successful',
        duration: '9.4s',
        summary: 'No high-risk PRs; posted compact summary.',
        logs: [
          '[09:00:01] Connected to GitHub MCP',
          '[09:00:10] Posted digest to #eng-reviews',
        ],
      },
    ],
  },
  {
    id: 'auto-security',
    title: 'Nightly Security Pass',
    description:
      'Scan the acme/backend-api repository for known security vulnerabilities, outdated dependencies, and unsafe token handling patterns before morning standup.',
    repo: 'acme/backend-api',
    branch: 'main',
    schedule: 'Daily at 01:30',
    scheduleDetail: 'Daily at 01:30 (America/Los_Angeles)',
    trigger: 'Schedule',
    llmProfile: 'security-careful',
    notification: 'Slack alert to #sec-ops',
    plugins: ['GitHub', 'Sentry'],
    active: true,
    createdAt: 'Feb 18, 2026',
    lastRun: '7h ago',
    prompt:
      'Scan the acme/backend-api repository for known security vulnerabilities, outdated dependencies, and unsafe token handling patterns.',
    activityLog: [
      {
        id: 'sec-1',
        timestampLabel: 'Tuesday, June 2, 2026 at 1:30 AM',
        status: 'Successful',
        duration: '28.5s',
        summary: '0 critical CVEs found across 142 dependencies.',
        logs: [
          '[01:30:02] Running dependency & AST security pass on acme/backend-api',
          '[01:30:30] Report archived; 0 critical advisories.',
        ],
      },
    ],
  },
  {
    id: 'auto-docs',
    title: 'Docs Sync on Push',
    description:
      'Monitor acme/docs for new pushes. For each push, generate a changelog-ready summary and verify internal anchor links across MDX guides.',
    repo: 'acme/docs',
    branch: 'main',
    schedule: 'Runs on every push',
    scheduleDetail: 'Webhook trigger on main branch push',
    trigger: 'Push Webhook',
    llmProfile: 'docs-fast',
    notification: 'GitHub PR comment',
    plugins: ['GitHub', 'Notion'],
    active: true,
    createdAt: 'Apr 11, 2026',
    lastRun: '2h ago',
    prompt:
      'Monitor acme/docs for new pushes. For each push, generate a changelog-ready summary and verify internal anchor links.',
    activityLog: [
      {
        id: 'doc-1',
        timestampLabel: 'Monday, June 1, 2026 at 4:12 PM',
        status: 'Successful',
        duration: '8.7s',
        summary: 'Verified 64 MDX links and appended changelog entry.',
        logs: [
          '[16:12:01] Push event received on acme/docs@main',
          '[16:12:09] All 64 internal anchor links valid',
        ],
      },
    ],
  },
  {
    id: 'auto-release',
    title: 'Release Readiness Review',
    description:
      'Compile a release readiness report: list open blockers, active incidents, and pending migrations before weekly production cut.',
    repo: 'acme/realtime-service',
    branch: 'release',
    schedule: 'Fridays at 11:00',
    scheduleDetail: 'Fridays at 11:00 (America/Los_Angeles)',
    trigger: 'Schedule',
    llmProfile: 'release-careful',
    notification: 'Slack post to #release-train',
    extraTags: ['+1'],
    plugins: ['GitHub', 'Linear', 'Datadog'],
    active: false,
    createdAt: 'Jan 22, 2026',
    lastRun: '4d ago',
    prompt:
      'Compile a release readiness report: list open blockers, active incidents, and pending database migrations.',
    activityLog: [
      {
        id: 'rel-1',
        timestampLabel: 'Friday, May 29, 2026 at 11:00 AM',
        status: 'Successful',
        duration: '19.4s',
        summary: 'All release gates passed; 0 P0 blockers.',
        logs: ['[11:00:01] Checked Linear cycle blockers and Datadog error budget.'],
      },
    ],
  },
  {
    id: 'auto-incident',
    title: 'Incident Webhook Summary',
    description:
      'Summarize incoming incident webhooks, categorize by severity, and post a digest to the on-call triage channel with recent deploy diffs.',
    repo: 'acme/incident-service',
    branch: 'main',
    schedule: 'On incident webhook',
    scheduleDetail: 'Webhook trigger from Sentry / PagerDuty',
    trigger: 'Webhook',
    llmProfile: 'incident-fast',
    notification: 'Slack alert to #oncall-triage',
    extraTags: ['+1'],
    plugins: ['Sentry', 'Slack', 'GitHub'],
    active: false,
    createdAt: 'Mar 29, 2026',
    lastRun: '6d ago',
    prompt:
      'Summarize incoming incident webhooks, categorize by severity, and correlate with recent commits.',
    activityLog: [
      {
        id: 'inc-1',
        timestampLabel: 'Wednesday, May 27, 2026 at 2:14 PM',
        status: 'Successful',
        duration: '6.3s',
        summary: 'Correlated spike with commit 9a4f2c1 in checkout worker.',
        logs: ['[14:14:02] Correlated stack trace with recent main commits.'],
      },
    ],
  },
];

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: 'wf-gh-pr',
    title: 'GitHub PR review copilot',
    category: 'Code review',
    description:
      'Watch pull requests, inspect the diff, and leave a concise review with risks and suggested follow-ups.',
    brand: 'github',
    integrationName: 'GitHub',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Watch pull requests, inspect the diff, and leave a concise review with risks and suggested follow-ups.',
    defaultRepo: 'acme/frontend-app',
    defaultSchedule: 'On PR opened',
  },
  {
    id: 'wf-gh-repo',
    title: 'GitHub repository monitor',
    category: 'Developer tools',
    description:
      'Watch a repository for @OpenHands mentions in issues and PR comments, start a conversation, and post the...',
    brand: 'github',
    integrationName: 'GitHub',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Watch repository for @OpenHands mentions in issues and PR comments and respond with actionable code patches.',
    defaultRepo: 'acme/backend-api',
    defaultSchedule: 'On mention webhook',
  },
  {
    id: 'wf-slack-standup',
    title: 'Slack standup digest',
    category: 'Team updates',
    description:
      "Summarize yesterday's Slack activity into an async standup note with blockers, decisions, and owners.",
    brand: 'slack',
    integrationName: 'Slack',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      "Summarize yesterday's Slack engineering activity into an async standup note with blockers, decisions, and owners.",
    defaultRepo: 'acme/frontend-app',
    defaultSchedule: 'Weekdays at 09:30',
  },
  {
    id: 'wf-slack-monitor',
    title: 'Slack channel monitor',
    category: 'Team communication',
    description:
      'Watch Slack channels for @openhands mentions, open a conversation with the message context, and reply in the...',
    brand: 'slack',
    integrationName: 'Slack',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Watch engineering Slack channels for @openhands mentions and reply in-thread with diagnostics.',
    defaultRepo: 'acme/backend-api',
    defaultSchedule: 'Realtime stream',
  },
  {
    id: 'wf-linear-triage',
    title: 'Linear issue triager',
    category: 'Project tracking',
    description:
      'Classify newly filed Linear bug reports, attach repro hints from codebase search, and assign team labels.',
    brand: 'linear',
    integrationName: 'Linear',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Classify newly filed Linear issues, map affected modules, and suggest priority labels.',
    defaultRepo: 'acme/frontend-app',
    defaultSchedule: 'Every 2 hours',
  },
  {
    id: 'wf-sentry-investigator',
    title: 'Sentry error investigator',
    category: 'Observability',
    description:
      'Inspect new Sentry stack traces, pinpoint the introducing commit, and draft a fix pull request.',
    brand: 'sentry',
    integrationName: 'Sentry',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Inspect new Sentry runtime exceptions, identify root cause commit, and prepare a unit-tested patch.',
    defaultRepo: 'acme/backend-api',
    defaultSchedule: 'On new issue alert',
  },
  {
    id: 'wf-datadog-watchdog',
    title: 'Datadog latency watchdog',
    category: 'Infrastructure',
    description:
      'Monitor p95 endpoint latency regressions and correlate anomalies with recent deployments.',
    brand: 'datadog',
    integrationName: 'Datadog',
    mcpRequiredText: '1 MCPs to connect before launch',
    defaultPrompt:
      'Monitor p95 API latency anomalies in Datadog and flag recent route changes.',
    defaultRepo: 'acme/realtime-service',
    defaultSchedule: 'Every 30 minutes',
  },
];

export const INITIAL_SKILLS: SkillItem[] = [
  {
    id: 'skill-code-review',
    name: 'code-review',
    sourcePath: 'github:OpenHands/extensions/skills/code-review',
    description:
      'Structured code review focused on correctness, security, and maintainability.',
    triggerType: 'Auto-discovery',
    version: 'v1.2.0',
    slashCommand: '/review',
    enabled: true,
    promptPreview:
      'Inspect changed files for race conditions, auth boundary gaps, unhandled promise rejections, and missing regression tests.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/code-review',
  },
  {
    id: 'skill-docker',
    name: 'docker',
    sourcePath: 'github:OpenHands/extensions/skills/docker',
    description: 'Run and manage containers, including local Docker daemon setup.',
    triggerType: 'Auto-discovery',
    version: 'v0.9.1',
    slashCommand: '/docker',
    enabled: true,
    promptPreview:
      'Verify multi-stage Dockerfile caching, non-root user permissions, and healthcheck readiness before container launch.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/docker',
  },
  {
    id: 'skill-prd',
    name: 'prd',
    sourcePath: 'github:OpenHands/extensions/skills/prd',
    description: 'Draft a product requirements document for a new feature.',
    triggerType: 'Trigger-based',
    version: 'v1.0.0',
    slashCommand: '/prd',
    enabled: true,
    promptPreview:
      'Produce a concise PRD covering problem statement, target personas, functional requirements, and measurable acceptance criteria.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/prd',
  },
  {
    id: 'skill-repo-rules',
    name: 'repo-rules',
    sourcePath: 'github:OpenHands/extensions/skills/repo-rules',
    description: 'Repository-specific coding standards and review checklist.',
    triggerType: 'Auto-discovery',
    version: 'Always active',
    slashCommand: 'Always active',
    enabled: true,
    promptPreview:
      'Enforce TypeScript strict mode, existing lint conventions, and zero breaking changes to public exports.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/repo-rules',
  },
  {
    id: 'skill-release-notes',
    name: 'release-notes',
    sourcePath: 'github:OpenHands/extensions/skills/release-notes',
    description: 'Generate release notes from merged pull requests.',
    triggerType: 'Auto-discovery',
    version: 'v1.1.0',
    slashCommand: '/releasenotes',
    enabled: true,
    promptPreview:
      'Group merged PRs since last tag into Features, Fixes, and Breaking Changes with contributor attribution.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/release-notes',
  },
  {
    id: 'skill-test-runner',
    name: 'test-runner',
    sourcePath: 'github:OpenHands/extensions/skills/test-runner',
    description: 'Run the project test suite and summarize failures.',
    triggerType: 'Auto-discovery',
    version: 'v1.0.3',
    slashCommand: '/test',
    enabled: true,
    promptPreview:
      'Detect Jest/Vitest/Pytest runner, execute affected specs first, and summarize failing assertions with file/line links.',
    installCurl: 'openhands skill install github:OpenHands/extensions/skills/test-runner',
  },
];

export const INITIAL_MCP_SERVERS: McpServerItem[] = [
  {
    id: 'mcp-slack-sse',
    name: 'https://mcp.example.com/slack/sse',
    transport: 'SSE',
    endpointOrCommand: 'https://mcp.example.com/slack/sse',
    description: 'Connected workspace Slack SSE bridge for channel digests and alerts.',
    installed: true,
    brand: 'slack',
  },
  {
    id: 'mcp-github-tools',
    name: 'github-tools',
    transport: 'STDIO',
    endpointOrCommand: 'npx -y @modelcontextprotocol/server-github',
    description: 'Local STDIO server exposing repository files, issues, and PR diff tools.',
    installed: true,
    brand: 'github',
  },
  {
    id: 'mcp-github',
    name: 'GitHub',
    transport: 'HTTP',
    endpointOrCommand: 'https://api.githubcopilot.com/mcp/',
    description:
      'Search code, manage issues and pull requests, and inspect repos via the GitHub API.',
    installed: false,
    brand: 'github',
  },
  {
    id: 'mcp-slack',
    name: 'Slack',
    transport: 'HTTP',
    endpointOrCommand: 'https://mcp.slack.com/http',
    description: 'Read channels, post messages, and search workspace history from your agent.',
    installed: false,
    brand: 'slack',
  },
  {
    id: 'mcp-tavily',
    name: 'Tavily',
    transport: 'STDIO',
    endpointOrCommand: 'npx -y tavily-mcp@latest',
    description:
      'Production-grade web search optimized for LLM agents. Free tier available.',
    installed: false,
    brand: 'tavily',
  },
  {
    id: 'mcp-linear',
    name: 'Linear',
    transport: 'SSE',
    endpointOrCommand: 'https://mcp.linear.app/sse',
    description: 'Browse and update Linear issues, cycles, and projects from the agent.',
    installed: false,
    brand: 'linear',
  },
  {
    id: 'mcp-notion',
    name: 'Notion',
    transport: 'STDIO',
    endpointOrCommand: 'npx -y @notionhq/notion-mcp-server',
    description:
      "Read and edit Notion pages, databases, and blocks via Notion's MCP server.",
    installed: false,
    brand: 'notion',
  },
  {
    id: 'mcp-ordinal',
    name: 'Ordinal',
    transport: 'HTTP',
    endpointOrCommand: 'https://mcp.tryordinal.com/http',
    description:
      'Social media posts, profiles, analytics, labels, approvals, and engagements.',
    installed: false,
    brand: 'ordinal',
  },
  {
    id: 'mcp-supabase',
    name: 'Supabase',
    transport: 'STDIO',
    endpointOrCommand: 'npx -y @supabase/mcp-server-supabase',
    description:
      'Query and manage your Supabase project, including database, auth, and storage.',
    installed: false,
    brand: 'supabase',
  },
  {
    id: 'mcp-sentry',
    name: 'Sentry',
    transport: 'HTTP',
    endpointOrCommand: 'https://mcp.sentry.dev/mcp',
    description:
      'Triage issues, inspect events, and run Seer fixes against your Sentry org.',
    installed: false,
    brand: 'sentry',
  },
  {
    id: 'mcp-datadog',
    name: 'Datadog',
    transport: 'HTTP',
    endpointOrCommand: 'https://mcp.datadoghq.com/http',
    description: 'Logs, metrics, monitors, incidents, and observability dashboards.',
    installed: false,
    brand: 'datadog',
  },
  {
    id: 'mcp-webflow',
    name: 'Webflow',
    transport: 'HTTP',
    endpointOrCommand: 'https://mcp.webflow.com/http',
    description: 'CMS items, sites, and web publishing workflows.',
    installed: false,
    brand: 'webflow',
  },
];

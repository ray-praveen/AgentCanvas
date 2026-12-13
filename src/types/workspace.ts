export type ActivePage =
  | { type: 'home' }
  | { type: 'conversation'; conversationId: string }
  | { type: 'automations' }
  | { type: 'automation-detail'; automationId: string }
  | { type: 'skills' }
  | { type: 'mcp' }
  | { type: 'billing' };

export type ConversationStatus = 'active' | 'idle' | 'archived';

export interface ToolActionItem {
  id: string;
  name: string;
  target: string;
  status: 'completed' | 'pending' | 'cancelled';
  output?: string;
}

export interface PendingActionPrompt {
  id: string;
  question: string;
  status: 'awaiting' | 'continued' | 'cancelled';
  nextStepSummary: string;
  nextActions: ToolActionItem[];
}

export interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  statusText?: string;
  modelUsed?: string;
  suggestions?: string[];
  actions?: ToolActionItem[];
  pendingConfirmation?: PendingActionPrompt;
  timestamp: string;
}

export interface WorkspaceFile {
  path: string;
  language: string;
  modified?: boolean;
  snippet: string;
}

export interface Conversation {
  id: string;
  title: string;
  relativeTime: string;
  status: ConversationStatus;
  workspace: string;
  model: string;
  profile: string;
  turns: ChatTurn[];
  files: WorkspaceFile[];
}

export interface ActivityLogEntry {
  id: string;
  timestampLabel: string;
  status: 'Successful' | 'Failed';
  duration: string;
  summary: string;
  logs: string[];
}

export interface AutomationItem {
  id: string;
  title: string;
  description: string;
  repo: string;
  branch: string;
  schedule: string;
  scheduleDetail: string;
  trigger: string;
  llmProfile: string;
  notification: string;
  extraTags?: string[];
  plugins: string[];
  active: boolean;
  createdAt: string;
  lastRun: string;
  prompt: string;
  activityLog: ActivityLogEntry[];
}

export type BrandKind =
  | 'slack'
  | 'github'
  | 'tavily'
  | 'linear'
  | 'notion'
  | 'ordinal'
  | 'supabase'
  | 'sentry'
  | 'datadog'
  | 'webflow'
  | 'custom';

export interface WorkflowTemplate {
  id: string;
  title: string;
  category: string;
  description: string;
  brand: Extract<BrandKind, 'github' | 'slack' | 'linear' | 'sentry' | 'datadog'>;
  integrationName: string;
  mcpRequiredText: string;
  defaultPrompt: string;
  defaultRepo: string;
  defaultSchedule: string;
}

export interface SkillItem {
  id: string;
  name: string;
  sourcePath: string;
  description: string;
  triggerType: 'Auto-discovery' | 'Trigger-based';
  version: string;
  slashCommand: string;
  enabled: boolean;
  promptPreview: string;
  installCurl: string;
}

export type McpTransport = 'SSE' | 'STDIO' | 'HTTP';

export interface McpServerItem {
  id: string;
  name: string;
  transport: McpTransport;
  endpointOrCommand: string;
  description: string;
  installed: boolean;
  brand: BrandKind;
}

export type PlanId = 'starter' | 'pro' | 'team';
export type BillingCycle = 'monthly' | 'annual';
export type PaymentMethodType = 'qr' | 'upi' | 'card' | 'atm' | 'netbanking';

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  tagline: string;
  monthlyInr: number;
  annualInr: number;
  badge?: string;
  features: string[];
}

export interface PaymentTransaction {
  id: string;
  orderId: string;
  paymentId: string;
  planId: PlanId;
  planName: string;
  billingCycle: BillingCycle;
  amountInr: number;
  method: PaymentMethodType;
  methodLabel: string;
  status: 'Captured' | 'Refunded';
  createdAt: string;
  receiptNumber: string;
}

export interface BillingStatusResponse {
  currentPlanId: PlanId;
  billingCycle: BillingCycle;
  razorpayConfigured: boolean;
  razorpayKeyId: string;
  userEmail: string;
  userName: string;
  transactions: PaymentTransaction[];
  plans: SubscriptionPlan[];
}

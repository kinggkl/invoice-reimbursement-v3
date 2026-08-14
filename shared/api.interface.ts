/* 前后端共享的类型写在这里 —— 发票报销系统 v3 Demo 唯一契约 */

// ============ 平台角色 ============

/** 平台角色 ID，必须与 lark-cli apps +role-list 返回的 role_id 逐字一致 */
export const APP_ROLES = {
  submitter: 'submitter',
  approver: 'approver',
  finance: 'finance',
  admin: 'admin',
} as const;
export type AppRole = (typeof APP_ROLES)[keyof typeof APP_ROLES];

/** 全部业务角色（页面基础准入用，OR 逻辑） */
export const ALL_APP_ROLES: AppRole[] = [
  APP_ROLES.submitter,
  APP_ROLES.approver,
  APP_ROLES.finance,
  APP_ROLES.admin,
];

// ============ 枚举 ============

export const INVOICE_CATEGORIES = [
  'transport',
  'meal',
  'accommodation',
  'office',
  'other',
] as const;
export type InvoiceCategory = (typeof INVOICE_CATEGORIES)[number];

export const INVOICE_CATEGORY_LABELS: Record<InvoiceCategory, string> = {
  transport: '交通',
  meal: '餐饮',
  accommodation: '住宿',
  office: '办公用品',
  other: '其他',
};

export const REIMBURSEMENT_STATUSES = [
  'pending',
  'approved',
  'processing',
  'paid',
  'rejected',
  'finance_returned',
  'withdrawn',
] as const;
export type ReimbursementStatus = (typeof REIMBURSEMENT_STATUSES)[number];

export const REIMBURSEMENT_STATUS_LABELS: Record<ReimbursementStatus, string> = {
  pending: '审批中',
  approved: '待财务复核',
  processing: '待打款',
  paid: '已支付',
  rejected: '已驳回',
  finance_returned: '财务退回',
  withdrawn: '已撤回',
};

export const REIMBURSEMENT_FINAL_STATUSES: ReimbursementStatus[] = [
  'paid',
  'rejected',
  'finance_returned',
  'withdrawn',
];

export const RESUBMITTABLE_STATUSES: ReimbursementStatus[] = [
  'rejected',
  'finance_returned',
  'withdrawn',
];

export const APPROVAL_STEP_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'skipped',
] as const;
export type ApprovalStepStatus = (typeof APPROVAL_STEP_STATUSES)[number];

export const APPROVAL_STEP_STATUS_LABELS: Record<ApprovalStepStatus, string> = {
  pending: '待审批',
  approved: '已通过',
  rejected: '已驳回',
  skipped: '已跳过',
};

export const PAYMENT_ACTIONS = [
  'review_pass',
  'return',
  'paid',
  'withdrawn',
] as const;
export type PaymentAction = (typeof PAYMENT_ACTIONS)[number];

export const PAYMENT_ACTION_LABELS: Record<PaymentAction, string> = {
  review_pass: '复核通过',
  return: '财务退回',
  paid: '确认打款',
  withdrawn: '提交人撤回',
};

export const APPROVAL_ACTIONS = ['approve', 'reject'] as const;
export type ApprovalAction = (typeof APPROVAL_ACTIONS)[number];

export const INVOICE_FILE_TYPES = ['image', 'pdf'] as const;
export type InvoiceFileType = (typeof INVOICE_FILE_TYPES)[number];

// ============ 合规预审 ============

export const PRECHECK_CONCLUSIONS = [
  'pass',
  'pass_with_warning',
  'need_human_review',
  'suggest_reject',
] as const;
export type PrecheckConclusion = (typeof PRECHECK_CONCLUSIONS)[number];

export const PRECHECK_CONCLUSION_LABELS: Record<PrecheckConclusion, string> = {
  pass: '建议通过',
  pass_with_warning: '建议通过（有提示）',
  need_human_review: '需人工复核',
  suggest_reject: '建议驳回',
};

export const RISK_LEVELS = ['low', 'medium', 'high'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

export const COMPLIANCE_SEVERITIES = ['error', 'warn', 'info'] as const;
export type ComplianceSeverity = (typeof COMPLIANCE_SEVERITIES)[number];

export const COMPLIANCE_STRICTNESS = ['strict', 'normal', 'lenient'] as const;
export type ComplianceStrictness = (typeof COMPLIANCE_STRICTNESS)[number];

export interface PrecheckHitRule {
  ruleId: string;
  ruleName: string;
  severity: ComplianceSeverity;
  matchReason: string;
}

export interface PrecheckRiskItem {
  code: string;
  title: string;
  severity: ComplianceSeverity;
  evidence: string;
  relatedRuleIds: string[];
  suggestion: string;
}

export interface PrecheckResult {
  conclusion: PrecheckConclusion;
  riskLevel: RiskLevel;
  overallAnalysis: string;
  confidence: number;
  hitRules: PrecheckHitRule[];
  risks: PrecheckRiskItem[];
  crossCheckSummary: string;
}

// ============ 发票 Invoice ============

export interface Invoice {
  id: string;
  invoiceNumber: string;
  invoiceCode: string | null;
  invoiceDate: string | null;
  amount: number;
  taxAmount: number | null;
  sellerName: string | null;
  buyerName: string | null;
  category: InvoiceCategory;
  fileUrl: string;
  fileType: InvoiceFileType;
  ocrRawText: string | null;
  reimbursementId: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateInvoiceDto {
  invoiceNumber: string;
  invoiceCode?: string;
  invoiceDate?: string;
  amount: number;
  taxAmount?: number;
  sellerName?: string;
  buyerName?: string;
  category: InvoiceCategory;
  fileUrl: string;
  fileType: InvoiceFileType;
  ocrRawText?: string;
}

export interface UpdateInvoiceDto {
  invoiceNumber?: string;
  invoiceCode?: string;
  invoiceDate?: string;
  amount?: number;
  taxAmount?: number;
  sellerName?: string;
  buyerName?: string;
  category?: InvoiceCategory;
}

export interface InvoiceListQuery {
  usage?: 'unused' | 'used';
  category?: InvoiceCategory;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface InvoiceListResponse {
  items: Invoice[];
  total: number;
  page: number;
  pageSize: number;
}

export interface InvoiceOcrRequestDto {
  fileUrl: string;
  fileType: InvoiceFileType;
}

export interface InvoiceOcrResult {
  invoiceNumber: string;
  invoiceCode: string;
  invoiceDate: string;
  amount: number;
  taxAmount: number;
  sellerName: string;
  buyerName: string;
  category: InvoiceCategory;
}

export interface InvoiceDuplicateResponse {
  duplicates: Invoice[];
}

// ============ 审批环节 ApprovalStep ============

export interface ApprovalStep {
  id: string;
  reimbursementId: string;
  stepOrder: number;
  approverId: string;
  status: ApprovalStepStatus;
  comment: string | null;
  actedAt: string | null;
  createdAt: string;
}

// ============ 财务处理记录 PaymentRecord ============

export interface PaymentRecord {
  id: string;
  reimbursementId: string;
  action: PaymentAction;
  operatorId: string;
  comment: string | null;
  paymentMethod: string | null;
  paymentRef: string | null;
  actedAt: string;
}

// ============ 报销单 Reimbursement ============

export interface Reimbursement {
  id: string;
  title: string;
  reason: string | null;
  totalAmount: number;
  status: ReimbursementStatus;
  currentStepOrder: number | null;
  submitterId: string;
  departmentId: string | null;
  departmentName: string | null;
  appliedRuleId: string | null;
  appliedRuleName: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  finishedAt: string | null;
  resubmittedFromId: string | null;
  precheckConclusion?: PrecheckConclusion | null;
  precheckRiskLevel?: RiskLevel | null;
  invoiceCount?: number;
  maxInvoiceAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReimbursementDetail extends Reimbursement {
  invoices: Invoice[];
  approvalSteps: ApprovalStep[];
  paymentRecords: PaymentRecord[];
  precheck: PrecheckResult | null;
}

export interface SmartSubmitDto {
  title: string;
  reason?: string;
  existingInvoiceIds: string[];
  departmentId: string;
  departmentName: string;
  resubmittedFromId?: string;
}

export interface ApprovalActionDto {
  comment?: string;
}

export interface ReimbursementListQuery {
  scope: 'mine' | 'toApprove';
  status?: ReimbursementStatus;
  statuses?: ReimbursementStatus[];
  page?: number;
  pageSize?: number;
}

export interface ReimbursementListResponse {
  items: Reimbursement[];
  total: number;
  page: number;
  pageSize: number;
}

// ============ 审批链预览 ============

export interface PreviewChainDto {
  totalAmount: number;
  categoryAmounts: Partial<Record<InvoiceCategory, number>>;
  departmentId: string;
}

export interface PreviewChainStep {
  userId: string;
  name: string;
  avatar?: string;
  source: 'dept_leader' | 'user';
}

export interface PreviewChainResponse {
  ruleId: string;
  ruleName: string;
  steps: PreviewChainStep[];
}

// ============ 审批人成员 ============

export interface ApproverMember {
  userId: string;
  name: string;
  avatar?: string;
  email?: string;
}

export interface ApproverListResponse {
  items: ApproverMember[];
}

// ============ 财务工作台 ============

export interface FinanceQueueQuery {
  status: Extract<
    ReimbursementStatus,
    'approved' | 'processing' | 'paid' | 'finance_returned'
  >;
  page?: number;
  pageSize?: number;
  precheckConclusion?: PrecheckConclusion;
  precheckRiskLevel?: RiskLevel;
  sortByRisk?: boolean;
}

export interface FinanceReturnDto {
  comment: string;
}

export interface FinanceReviewPassDto {
  comment?: string;
}

export interface FinanceMarkPaidDto {
  paymentMethod: string;
  paymentRef?: string;
}

export interface FinanceQueueCountsResponse {
  approved: number;
  processing: number;
  paid: number;
  financeReturned: number;
}

// ============ 管理员配置：审批规则 ============

export type ApprovalRuleNode =
  | { type: 'dept_leader' }
  | { type: 'user'; userId: string; name: string };

export interface ApprovalRule {
  id: string;
  name: string;
  priority: number;
  isActive: boolean;
  isFallback: boolean;
  minAmount: number | null;
  maxAmount: number | null;
  categories: InvoiceCategory[] | null;
  departmentIds: string[] | null;
  approverChain: ApprovalRuleNode[];
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalRuleListResponse {
  items: ApprovalRule[];
}

export interface CreateApprovalRuleDto {
  name: string;
  minAmount?: number;
  maxAmount?: number;
  categories?: InvoiceCategory[];
  departmentIds?: string[];
  approverChain: ApprovalRuleNode[];
  isActive?: boolean;
}

export interface UpdateApprovalRuleDto {
  name?: string;
  minAmount?: number | null;
  maxAmount?: number | null;
  categories?: InvoiceCategory[] | null;
  departmentIds?: string[] | null;
  approverChain?: ApprovalRuleNode[];
  isActive?: boolean;
}

export interface ReorderApprovalRulesDto {
  orderedIds: string[];
}

// ============ 管理员配置：部门 ============

export interface DepartmentConfig {
  id: string;
  departmentId: string;
  openDepartmentId: string | null;
  departmentName: string;
  leaderId: string;
  parentDepartmentId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentConfigListResponse {
  items: DepartmentConfig[];
}

export interface CreateDepartmentConfigDto {
  departmentId: string;
  openDepartmentId?: string;
  departmentName: string;
  leaderId: string;
  parentDepartmentId?: string;
}

export interface UpdateDepartmentConfigDto {
  departmentName?: string;
  openDepartmentId?: string;
  leaderId?: string;
  parentDepartmentId?: string | null;
  isActive?: boolean;
}

export interface ActiveDepartmentItem {
  departmentId: string;
  departmentName: string;
}

export interface ActiveDepartmentsResponse {
  items: ActiveDepartmentItem[];
}

// ============ 管理员配置：合规规则 ============

export interface ComplianceRule {
  id: string;
  name: string;
  ruleText: string;
  severity: ComplianceSeverity;
  strictness: ComplianceStrictness;
  isEnabled: boolean;
  sortOrder: number;
  categories: InvoiceCategory[] | null;
  departmentIds: string[] | null;
  minAmount: number | null;
  maxAmount: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceRuleListResponse {
  items: ComplianceRule[];
}

export interface CreateComplianceRuleDto {
  name: string;
  ruleText: string;
  severity?: ComplianceSeverity;
  strictness?: ComplianceStrictness;
  isEnabled?: boolean;
  categories?: InvoiceCategory[];
  departmentIds?: string[];
  minAmount?: number;
  maxAmount?: number;
}

export interface UpdateComplianceRuleDto {
  name?: string;
  ruleText?: string;
  severity?: ComplianceSeverity;
  strictness?: ComplianceStrictness;
  isEnabled?: boolean;
  categories?: InvoiceCategory[] | null;
  departmentIds?: string[] | null;
  minAmount?: number | null;
  maxAmount?: number | null;
  sortOrder?: number;
}

export interface ReorderComplianceRulesDto {
  orderedIds: string[];
}

// ============ 政策库与智能问答 ============

export interface PolicyDoc {
  id: string;
  title: string;
  content: string;
  sourceUrl: string | null;
  category: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PolicyDocListResponse {
  items: PolicyDoc[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreatePolicyDocDto {
  title: string;
  content: string;
  sourceUrl?: string;
  category?: string;
  isActive?: boolean;
}

export interface UpdatePolicyDocDto {
  title?: string;
  content?: string;
  sourceUrl?: string | null;
  category?: string | null;
  isActive?: boolean;
}

export interface PolicyAskDto {
  question: string;
}

export interface PolicySource {
  id: string;
  title: string;
}

export interface PolicyAskResponse {
  answer: string;
  sources: PolicySource[];
}

// ============ 看板统计与异常预警 ============

export interface CategoryStat {
  category: InvoiceCategory;
  amount: number;
  count: number;
}

export interface MonthlyTrendPoint {
  month: string;
  amount: number;
}

export interface DashboardStatsResponse {
  totalAmountThisMonth: number;
  pendingCount: number;
  approvedCount: number;
  rejectedCount: number;
  toApproveCount: number;
  invoiceCount: number;
  categoryBreakdown: CategoryStat[];
  monthlyTrend: MonthlyTrendPoint[];
  financePendingReviewCount?: number;
  financePendingPaymentCount?: number;
}

export interface AnomalyItem {
  code: string;
  severity: 'error' | 'warn' | 'info';
  title: string;
  detail: string;
  reimbursementId: string | null;
  invoiceId: string | null;
}

export interface AnomalyListResponse {
  items: AnomalyItem[];
}

export interface NavCountsResponse {
  toApproveCount: number;
  financeQueueCount: number;
}

// ============ 应用配置 ============

export interface AppSettings {
  notifyWebhookUrl: string;
  notifyWebhookSecret: string;
  appBaseUrl: string;
  largeAmountThreshold: number;
  reminderDays: number;
}

export interface UpdateAppSettingsDto {
  notifyWebhookUrl?: string;
  notifyWebhookSecret?: string;
  appBaseUrl?: string;
  largeAmountThreshold?: number;
  reminderDays?: number;
}

export interface UiConfigResponse {
  largeAmountThreshold: number;
}

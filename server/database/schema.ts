/* eslint-disable */
/** auto generated, do not edit */
import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, numeric, pgTable, text, uniqueIndex, uuid, varchar, customType } from "drizzle-orm/pg-core"

export const customTimestamptz = customType<{
  data: Date;
  driverData: string;
  config: { precision?: number };
}>({
  dataType(config) {
    const precision = typeof config?.precision !== 'undefined'
      ? ` (${config.precision})`
      : '';
    return `timestamptz${precision}`;
  },
  toDriver(value: Date | string | number) {
    if (value == null) return value as any;
    if (typeof value === 'number') return new Date(value).toISOString();
    if (typeof value === 'string') return value;
    if (value instanceof Date) return value.toISOString();
    throw new Error('Invalid timestamp value');
  },
  fromDriver(value: string | Date): Date {
    if (value instanceof Date) return value;
    return new Date(value);
  },
});

export const userProfile = customType<{
  data: string;
  driverData: string;
}>({
  dataType() {
    return 'user_profile';
  },
  toDriver(value: string) {
    return sql`ROW(${value})::user_profile`;
  },
  fromDriver(value: string) {
    const [userId] = value.slice(1, -1).split(',');
    return userId.trim();
  },
});

export type FileAttachment = {
  bucket_id: string;
  file_path: string;
};

export const fileAttachment = customType<{
  data: FileAttachment;
  driverData: string;
}>({
  dataType() {
    return 'file_attachment';
  },
  toDriver(value: FileAttachment) {
    return sql`ROW(${value.bucket_id},${value.file_path})::file_attachment`;
  },
  fromDriver(value: string): FileAttachment {
    const [bucketId, filePath] = value.slice(1, -1).split(',');
    return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
  },
});

export function escapeLiteral(str: string): string {
  return "'" + str.replace(/'/g, "''") + "'";
}

export const userProfileArray = customType<{
  data: string[];
  driverData: string;
}>({
  dataType() {
    return 'user_profile[]';
  },
  toDriver(value: string[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::user_profile[]`;
    }
    const elements = value.map(id => `ROW(${escapeLiteral(id)})::user_profile`).join(',');
    return sql.raw(`ARRAY[${elements}]::user_profile[]`);
  },
  fromDriver(value: string): string[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => m.slice(1, -1).split(',')[0].trim());
  },
});

export const fileAttachmentArray = customType<{
  data: FileAttachment[];
  driverData: string;
}>({
  dataType() {
    return 'file_attachment[]';
  },
  toDriver(value: FileAttachment[]) {
    if (!value || value.length === 0) {
      return sql`'{}'::file_attachment[]`;
    }
    const elements = value.map(f =>
      `ROW(${escapeLiteral(f.bucket_id)},${escapeLiteral(f.file_path)})::file_attachment`
    ).join(',');
    return sql.raw(`ARRAY[${elements}]::file_attachment[]`);
  },
  fromDriver(value: string): FileAttachment[] {
    if (!value || value === '{}') return [];
    const inner = value.slice(1, -1);
    const matches = inner.match(/\([^)]*\)/g) || [];
    return matches.map(m => {
      const [bucketId, filePath] = m.slice(1, -1).split(',');
      return { bucket_id: bucketId.trim(), file_path: filePath.trim() };
    });
  },
});

export const appConfig = pgTable("app_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  configKey: varchar("config_key", { length: 64 }).notNull().unique(),
  configValue: text("config_value").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uk_app_config_key").on(table.configKey),
]);

export const policyDoc = pgTable("policy_doc", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title", { length: 255 }).notNull(),
  content: text("content").notNull(),
  sourceUrl: text("source_url"),
  category: varchar("category", { length: 50 }),
  isActive: boolean("is_active").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_policy_doc_active").on(table.isActive),
]);

export const complianceRule = pgTable("compliance_rule", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),
  ruleText: text("rule_text").notNull(),
  severity: varchar("severity", { length: 20 }).notNull().default('warn'),
  strictness: varchar("strictness", { length: 20 }).notNull().default('normal'),
  isEnabled: boolean("is_enabled").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  /**
   * @type string[]
   */
  categories: jsonb("categories"),
  /**
   * @type string[]
   */
  departmentIds: jsonb("department_ids"),
  minAmount: numeric("min_amount"),
  maxAmount: numeric("max_amount"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_compliance_rule_enabled_sort").on(table.isEnabled, table.sortOrder),
]);

export const departmentConfig = pgTable("department_config", {
  id: uuid("id").primaryKey().defaultRandom(),
  departmentId: varchar("department_id", { length: 64 }).notNull().unique(),
  openDepartmentId: varchar("open_department_id", { length: 128 }),
  departmentName: varchar("department_name", { length: 255 }).notNull(),
  leader: userProfile("leader").notNull(),
  parentDepartmentId: varchar("parent_department_id", { length: 64 }),
  isActive: boolean("is_active").notNull().default(true),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uk_department_config_department_id").on(table.departmentId),
  // Complex index: CREATE INDEX idx_department_config_leader ON department_config USING btree (((leader).user_id)),
]);

export const approvalRule = pgTable("approval_rule", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),
  priority: integer("priority").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  isFallback: boolean("is_fallback").notNull().default(false),
  minAmount: numeric("min_amount"),
  maxAmount: numeric("max_amount"),
  /**
   * @type string[]
   */
  categories: jsonb("categories"),
  /**
   * @type string[]
   */
  departmentIds: jsonb("department_ids"),
  /**
   * @type { type: "dept_leader" | "user"; userId?: string; name?: string }
   */
  approverChain: jsonb("approver_chain").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uk_approval_rule_priority").on(table.priority),
  index("idx_approval_rule_active").on(table.isActive),
]);

export const paymentRecord = pgTable("payment_record", {
  id: uuid("id").primaryKey().defaultRandom(),
  reimbursementId: uuid("reimbursement_id").notNull(),
  action: varchar("action", { length: 20 }).notNull(),
  operator: userProfile("operator").notNull(),
  comment: text("comment"),
  paymentMethod: varchar("payment_method", { length: 50 }),
  paymentRef: varchar("payment_ref", { length: 100 }),
  actedAt: customTimestamptz("acted_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_payment_record_reimbursement_id").on(table.reimbursementId),
]);

export const approvalStep = pgTable("approval_step", {
  id: uuid("id").primaryKey().defaultRandom(),
  reimbursementId: uuid("reimbursement_id").notNull(),
  stepOrder: integer("step_order").notNull(),
  approver: userProfile("approver").notNull(),
  status: varchar("status", { length: 20 }).notNull().default('pending'),
  comment: text("comment"),
  actedAt: customTimestamptz("acted_at", { precision: 3 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_approval_step_reimbursement_id").on(table.reimbursementId),
  // Complex index: CREATE INDEX idx_approval_step_approver ON approval_step USING btree (((approver).user_id)),
]);

export const reimbursementInvoice = pgTable("reimbursement_invoice", {
  id: uuid("id").primaryKey().defaultRandom(),
  reimbursementId: uuid("reimbursement_id").notNull(),
  invoiceId: uuid("invoice_id").notNull(),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uk_reimbursement_invoice_pair").on(table.reimbursementId, table.invoiceId),
  index("idx_ri_reimbursement_id").on(table.reimbursementId),
  index("idx_ri_invoice_id").on(table.invoiceId),
]);

export const reimbursement = pgTable("reimbursement", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: varchar("title", { length: 255 }).notNull(),
  reason: text("reason"),
  totalAmount: numeric("total_amount").notNull().default('0'),
  status: varchar("status", { length: 20 }).notNull().default('pending'),
  currentStepOrder: integer("current_step_order"),
  submittedAt: customTimestamptz("submitted_at", { precision: 3 }),
  finishedAt: customTimestamptz("finished_at", { precision: 3 }),
  departmentId: varchar("department_id", { length: 64 }),
  departmentName: varchar("department_name", { length: 255 }),
  appliedRuleId: uuid("applied_rule_id"),
  appliedRuleName: varchar("applied_rule_name", { length: 255 }),
  approvedAt: customTimestamptz("approved_at", { precision: 3 }),
  paidAt: customTimestamptz("paid_at", { precision: 3 }),
  resubmittedFromId: uuid("resubmitted_from_id"),
  /**
   * @type { conclusion: string; riskLevel: string; hitRules: { ruleId: string; ruleName: string; severity: string; matchReason: string }[]; risks: { code: string; title: string; severity: string; evidence: string; suggestion: string }[]; overallAnalysis: string }
   */
  precheckResult: jsonb("precheck_result"),
  precheckConclusion: varchar("precheck_conclusion", { length: 40 }),
  precheckRiskLevel: varchar("precheck_risk_level", { length: 20 }),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  index("idx_reimbursement_status").on(table.status),
  index("idx_reimbursement_department_id").on(table.departmentId),
  index("idx_reimbursement_created_at").on(table.createdAt),
]);

export const invoice = pgTable("invoice", {
  id: uuid("id").primaryKey().defaultRandom(),
  invoiceNumber: varchar("invoice_number", { length: 100 }).notNull().unique(),
  invoiceCode: varchar("invoice_code", { length: 100 }),
  invoiceDate: customTimestamptz("invoice_date", { precision: 3 }),
  amount: numeric("amount").notNull(),
  taxAmount: numeric("tax_amount"),
  sellerName: varchar("seller_name", { length: 255 }),
  buyerName: varchar("buyer_name", { length: 255 }),
  category: varchar("category", { length: 50 }).notNull().default('other'),
  fileUrl: text("file_url").notNull(),
  fileType: varchar("file_type", { length: 10 }).notNull().default('image'),
  ocrRawText: text("ocr_raw_text"),
  reimbursementId: uuid("reimbursement_id"),
  // System field: Creation time (auto-filled, do not modify)
  createdAt: customTimestamptz("_created_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Creator (auto-filled, do not modify)
  createdBy: userProfile("_created_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
  // System field: Update time (auto-filled, do not modify)
  updatedAt: customTimestamptz("_updated_at", { precision: 3 }).notNull().default(sql`CURRENT_TIMESTAMP`),
  // System field: Updater (auto-filled, do not modify)
  updatedBy: userProfile("_updated_by").default(sql`CASE
    WHEN (current_setting('app.user_id'::text, true) = ''::text) THEN NULL`),
}, (table) => [
  uniqueIndex("uk_invoice_number").on(table.invoiceNumber),
  index("idx_invoice_reimbursement_id").on(table.reimbursementId),
  index("idx_invoice_created_at").on(table.createdAt),
]);

// table aliases
export const appConfigTable = appConfig;
export const approvalRuleTable = approvalRule;
export const approvalStepTable = approvalStep;
export const complianceRuleTable = complianceRule;
export const departmentConfigTable = departmentConfig;
export const invoiceTable = invoice;
export const paymentRecordTable = paymentRecord;
export const policyDocTable = policyDoc;
export const reimbursementTable = reimbursement;
export const reimbursementInvoiceTable = reimbursementInvoice;

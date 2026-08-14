import {
  APPROVAL_STEP_STATUSES,
  PAYMENT_ACTIONS,
  PRECHECK_CONCLUSIONS,
  RISK_LEVELS,
  REIMBURSEMENT_STATUSES,
  type ApprovalStep,
  type ApprovalStepStatus,
  type PaymentAction,
  type PaymentRecord,
  type PrecheckResult,
  type Reimbursement,
  type ReimbursementDetail,
  type ReimbursementStatus,
  type RiskLevel,
  type PrecheckConclusion,
} from '@shared/api.interface';
import {
  approvalStep,
  invoice,
  paymentRecord,
  reimbursement,
} from '@server/database/schema';

import { mapInvoiceRow, type InvoiceRow } from '../invoices/invoices.mapper';

type ReimbursementRow = typeof reimbursement.$inferSelect;
type ApprovalStepRow = typeof approvalStep.$inferSelect;
type PaymentRecordRow = typeof paymentRecord.$inferSelect;

export interface ReimbursementListExtras {
  invoiceCount?: number;
  maxInvoiceAmount?: number;
}

export interface ReimbursementDetailRows {
  reimbursement: ReimbursementRow;
  invoices: InvoiceRow[];
  approvalSteps: ApprovalStepRow[];
  paymentRecords: PaymentRecordRow[];
}

const toIsoString = (value: Date | null): string | null =>
  value === null ? null : value.toISOString();

const normalizeStatus = (value: string): ReimbursementStatus =>
  REIMBURSEMENT_STATUSES.includes(value as ReimbursementStatus)
    ? (value as ReimbursementStatus)
    : 'pending';

const normalizeStepStatus = (value: string): ApprovalStepStatus =>
  APPROVAL_STEP_STATUSES.includes(value as ApprovalStepStatus)
    ? (value as ApprovalStepStatus)
    : 'pending';

const normalizePaymentAction = (value: string): PaymentAction =>
  PAYMENT_ACTIONS.includes(value as PaymentAction)
    ? (value as PaymentAction)
    : 'return';

const normalizeConclusion = (
  value: string | null,
): PrecheckConclusion | null => {
  if (value === null) {
    return null;
  }
  return PRECHECK_CONCLUSIONS.includes(value as PrecheckConclusion)
    ? (value as PrecheckConclusion)
    : null;
};

const normalizeRiskLevel = (value: string | null): RiskLevel | null => {
  if (value === null) {
    return null;
  }
  return RISK_LEVELS.includes(value as RiskLevel) ? (value as RiskLevel) : null;
};

const isPrecheckResult = (value: unknown): value is PrecheckResult => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate: Record<string, unknown> = value as Record<string, unknown>;
  return (
    typeof candidate.conclusion === 'string' &&
    typeof candidate.riskLevel === 'string' &&
    typeof candidate.overallAnalysis === 'string' &&
    typeof candidate.confidence === 'number' &&
    Array.isArray(candidate.hitRules) &&
    Array.isArray(candidate.risks) &&
    typeof candidate.crossCheckSummary === 'string'
  );
};

const mapPrecheck = (value: unknown): PrecheckResult | null =>
  isPrecheckResult(value) ? value : null;

export const mapReimbursementRow = (
  row: ReimbursementRow,
  extras: ReimbursementListExtras = {},
): Reimbursement => ({
  id: row.id,
  title: row.title,
  reason: row.reason,
  totalAmount: Number(row.totalAmount),
  status: normalizeStatus(row.status),
  currentStepOrder: row.currentStepOrder,
  submitterId: row.createdBy ?? '',
  departmentId: row.departmentId,
  departmentName: row.departmentName,
  appliedRuleId: row.appliedRuleId,
  appliedRuleName: row.appliedRuleName,
  submittedAt: toIsoString(row.submittedAt),
  approvedAt: toIsoString(row.approvedAt),
  paidAt: toIsoString(row.paidAt),
  finishedAt: toIsoString(row.finishedAt),
  resubmittedFromId: row.resubmittedFromId,
  precheckConclusion: normalizeConclusion(row.precheckConclusion),
  precheckRiskLevel: normalizeRiskLevel(row.precheckRiskLevel),
  invoiceCount: extras.invoiceCount,
  maxInvoiceAmount: extras.maxInvoiceAmount,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const mapApprovalStepRow = (row: ApprovalStepRow): ApprovalStep => ({
  id: row.id,
  reimbursementId: row.reimbursementId,
  stepOrder: row.stepOrder,
  approverId: row.approver,
  status: normalizeStepStatus(row.status),
  comment: row.comment,
  actedAt: toIsoString(row.actedAt),
  createdAt: row.createdAt.toISOString(),
});

export const mapPaymentRecordRow = (row: PaymentRecordRow): PaymentRecord => ({
  id: row.id,
  reimbursementId: row.reimbursementId,
  action: normalizePaymentAction(row.action),
  operatorId: row.operator,
  comment: row.comment,
  paymentMethod: row.paymentMethod,
  paymentRef: row.paymentRef,
  actedAt: row.actedAt.toISOString(),
});

export const mapReimbursementDetailRows = (
  rows: ReimbursementDetailRows,
): ReimbursementDetail => ({
  ...mapReimbursementRow(rows.reimbursement, {
    invoiceCount: rows.invoices.length,
    maxInvoiceAmount:
      rows.invoices.length === 0
        ? undefined
        : Math.max(
            ...rows.invoices.map((row: InvoiceRow): number =>
              Number(row.amount),
            ),
          ),
  }),
  invoices: rows.invoices.map((row: InvoiceRow) => mapInvoiceRow(row)),
  approvalSteps: rows.approvalSteps.map((row: ApprovalStepRow) =>
    mapApprovalStepRow(row),
  ),
  paymentRecords: rows.paymentRecords.map((row: PaymentRecordRow) =>
    mapPaymentRecordRow(row),
  ),
  precheck: mapPrecheck(rows.reimbursement.precheckResult),
});

export type { ApprovalStepRow, PaymentRecordRow, ReimbursementRow };

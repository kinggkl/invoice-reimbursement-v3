import {
  type ApprovalRule,
  type ComplianceRule,
  type DepartmentConfig,
  type PolicyDoc,
} from '@shared/api.interface';
import {
  approvalRule,
  complianceRule,
  departmentConfig,
  policyDoc,
} from '@server/database/schema';

type ApprovalRuleRow = typeof approvalRule.$inferSelect;
type DepartmentRow = typeof departmentConfig.$inferSelect;
type ComplianceRuleRow = typeof complianceRule.$inferSelect;
type PolicyDocRow = typeof policyDoc.$inferSelect;

const iso = (value: Date): string => value.toISOString();
const numberOrNull = (value: string | null): number | null =>
  value === null ? null : Number(value);

export const mapApprovalRule = (row: ApprovalRuleRow): ApprovalRule => ({
  id: row.id, name: row.name, priority: row.priority, isActive: row.isActive,
  isFallback: row.isFallback, minAmount: numberOrNull(row.minAmount),
  maxAmount: numberOrNull(row.maxAmount),
  categories: row.categories as ApprovalRule['categories'],
  departmentIds: row.departmentIds as string[] | null,
  approverChain: row.approverChain as ApprovalRule['approverChain'],
  createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt),
});

export const mapDepartment = (row: DepartmentRow): DepartmentConfig => ({
  id: row.id, departmentId: row.departmentId,
  openDepartmentId: row.openDepartmentId, departmentName: row.departmentName,
  leaderId: row.leader, parentDepartmentId: row.parentDepartmentId,
  isActive: row.isActive, createdAt: iso(row.createdAt),
  updatedAt: iso(row.updatedAt),
});

export const mapComplianceRule = (row: ComplianceRuleRow): ComplianceRule => ({
  id: row.id, name: row.name, ruleText: row.ruleText, severity: row.severity as ComplianceRule['severity'],
  strictness: row.strictness as ComplianceRule['strictness'], isEnabled: row.isEnabled,
  sortOrder: row.sortOrder, categories: row.categories as ComplianceRule['categories'],
  departmentIds: row.departmentIds as string[] | null,
  minAmount: numberOrNull(row.minAmount), maxAmount: numberOrNull(row.maxAmount),
  createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt),
});

export const mapPolicyDoc = (row: PolicyDocRow): PolicyDoc => ({
  id: row.id, title: row.title, content: row.content, sourceUrl: row.sourceUrl,
  category: row.category, isActive: row.isActive, createdAt: iso(row.createdAt),
  updatedAt: iso(row.updatedAt),
});

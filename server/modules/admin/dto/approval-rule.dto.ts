import type { CreateApprovalRuleDto, UpdateApprovalRuleDto, ReorderApprovalRulesDto } from '@shared/api.interface';
export class CreateApprovalRuleInput implements CreateApprovalRuleDto { name!: string; minAmount?: number; maxAmount?: number; categories?: CreateApprovalRuleDto['categories']; departmentIds?: string[]; approverChain!: CreateApprovalRuleDto['approverChain']; isActive?: boolean; }
export class UpdateApprovalRuleInput implements UpdateApprovalRuleDto { name?: string; minAmount?: number | null; maxAmount?: number | null; categories?: UpdateApprovalRuleDto['categories']; departmentIds?: string[] | null; approverChain?: UpdateApprovalRuleDto['approverChain']; isActive?: boolean; }
export class ReorderApprovalRulesInput implements ReorderApprovalRulesDto { orderedIds!: string[]; }

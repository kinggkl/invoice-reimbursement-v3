import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  INVOICE_CATEGORIES,
  type ApprovalRuleNode,
  type InvoiceCategory,
  type PreviewChainResponse,
  type PreviewChainStep,
} from '@shared/api.interface';
import { and, asc, eq } from 'drizzle-orm';

import { approvalRule, departmentConfig } from '@server/database/schema';

export interface RuleEngineInput {
  totalAmount: number;
  categoryAmounts: Partial<Record<InvoiceCategory, number>>;
  departmentId: string;
}

export interface ResolvedApprovalStep {
  userId: string;
  name: string;
  avatar?: string;
  source: 'dept_leader' | 'user';
}

export interface MatchedApprovalRule {
  ruleId: string;
  ruleName: string;
  steps: ResolvedApprovalStep[];
}

type ApprovalRuleRow = typeof approvalRule.$inferSelect;

const toNullableNumber = (value: string | null): number | null => {
  if (value === null) {
    return null;
  }
  const numberValue: number = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

const readStringArray = (value: unknown): string[] | null => {
  if (value === null || value === undefined) {
    return null;
  }
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (item: unknown): item is string => typeof item === 'string',
  );
};

const readApprovalRuleNodes = (value: unknown): ApprovalRuleNode[] => {
  if (!Array.isArray(value)) {
    throw new BadRequestException('审批规则审批链配置不合法');
  }

  const nodes: ApprovalRuleNode[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) {
      throw new BadRequestException('审批规则审批链配置不合法');
    }
    const candidate: Record<string, unknown> = item as Record<string, unknown>;
    if (candidate.type === 'dept_leader') {
      nodes.push({ type: 'dept_leader' });
      continue;
    }
    if (
      candidate.type === 'user' &&
      typeof candidate.userId === 'string' &&
      candidate.userId.length > 0 &&
      typeof candidate.name === 'string'
    ) {
      nodes.push({
        type: 'user',
        userId: candidate.userId,
        name: candidate.name,
      });
      continue;
    }
    throw new BadRequestException('审批规则审批链配置不合法');
  }
  if (nodes.length === 0) {
    throw new BadRequestException('审批规则审批链不能为空');
  }
  return nodes;
};

const getPrimaryCategory = (
  categoryAmounts: Partial<Record<InvoiceCategory, number>>,
): InvoiceCategory | undefined => {
  let primaryCategory: InvoiceCategory | undefined;
  let primaryAmount: number = -Infinity;
  let hasCategory: boolean = false;
  for (const category of INVOICE_CATEGORIES) {
    if (!Object.prototype.hasOwnProperty.call(categoryAmounts, category)) {
      continue;
    }
    const amount: number = categoryAmounts[category] ?? 0;
    hasCategory = true;
    if (amount > primaryAmount) {
      primaryAmount = amount;
      primaryCategory = category;
    }
  }
  return hasCategory ? primaryCategory : undefined;
};

@Injectable()
export class RuleEngineService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async previewChain(input: RuleEngineInput): Promise<PreviewChainResponse> {
    const matchedRule: ApprovalRuleRow = await this.findRule(input);
    const steps: ResolvedApprovalStep[] = await this.resolveChain(
      matchedRule,
      input.departmentId,
      true,
    );
    return {
      ruleId: matchedRule.id,
      ruleName: matchedRule.name,
      steps: steps.map(
        (step: ResolvedApprovalStep): PreviewChainStep => ({ ...step }),
      ),
    };
  }

  async resolveForSubmit(input: RuleEngineInput): Promise<MatchedApprovalRule> {
    const matchedRule: ApprovalRuleRow = await this.findRule(input);
    const steps: ResolvedApprovalStep[] = await this.resolveChain(
      matchedRule,
      input.departmentId,
      false,
    );
    return {
      ruleId: matchedRule.id,
      ruleName: matchedRule.name,
      steps,
    };
  }

  private async findRule(input: RuleEngineInput): Promise<ApprovalRuleRow> {
    if (!Number.isFinite(input.totalAmount) || input.totalAmount < 0) {
      throw new BadRequestException('报销金额不合法');
    }

    const rows: ApprovalRuleRow[] = await this.db
      .select()
      .from(approvalRule)
      .where(eq(approvalRule.isActive, true))
      .orderBy(asc(approvalRule.priority));
    const primaryCategory: InvoiceCategory | undefined = getPrimaryCategory(
      input.categoryAmounts,
    );
    const matchedRule: ApprovalRuleRow | undefined = rows.find(
      (row: ApprovalRuleRow): boolean =>
        !row.isFallback && this.matchesRule(row, input, primaryCategory),
    );
    if (matchedRule !== undefined) {
      return matchedRule;
    }

    const fallbackRule: ApprovalRuleRow | undefined = rows.find(
      (row: ApprovalRuleRow): boolean => row.isFallback,
    );
    if (fallbackRule === undefined) {
      throw new BadRequestException('未配置兜底审批规则');
    }
    return fallbackRule;
  }

  private matchesRule(
    row: ApprovalRuleRow,
    input: RuleEngineInput,
    primaryCategory: InvoiceCategory | undefined,
  ): boolean {
    const minAmount: number | null = toNullableNumber(row.minAmount);
    const maxAmount: number | null = toNullableNumber(row.maxAmount);
    if (minAmount !== null && input.totalAmount < minAmount) {
      return false;
    }
    if (maxAmount !== null && input.totalAmount >= maxAmount) {
      return false;
    }

    const categories: string[] | null = readStringArray(row.categories);
    if (
      categories !== null &&
      (primaryCategory === undefined || !categories.includes(primaryCategory))
    ) {
      return false;
    }

    const departmentIds: string[] | null = readStringArray(row.departmentIds);
    return departmentIds === null || departmentIds.includes(input.departmentId);
  }

  private async resolveChain(
    row: ApprovalRuleRow,
    departmentId: string,
    allowUnresolvedLeader: boolean,
  ): Promise<ResolvedApprovalStep[]> {
    const nodes: ApprovalRuleNode[] = readApprovalRuleNodes(row.approverChain);
    const steps: ResolvedApprovalStep[] = [];
    for (const node of nodes) {
      if (node.type === 'user') {
        steps.push({
          userId: node.userId,
          name: node.name,
          source: 'user',
        });
        continue;
      }

      const leaderId: string | null =
        await this.findDepartmentLeader(departmentId);
      if (leaderId === null) {
        if (!allowUnresolvedLeader) {
          throw new BadRequestException('审批链未配置部门负责人');
        }
        steps.push({
          userId: '',
          name: '部门负责人',
          source: 'dept_leader',
        });
        continue;
      }
      steps.push({
        userId: leaderId,
        name: '部门负责人',
        source: 'dept_leader',
      });
    }
    return steps;
  }

  private async findDepartmentLeader(
    departmentId: string,
  ): Promise<string | null> {
    const visited: Set<string> = new Set<string>();
    let currentDepartmentId: string | null = departmentId;
    for (let depth: number = 0; depth < 50; depth += 1) {
      if (currentDepartmentId === null || visited.has(currentDepartmentId)) {
        return null;
      }
      visited.add(currentDepartmentId);
      const rows: Array<{
        leader: string;
        parentDepartmentId: string | null;
      }> = await this.db
        .select({
          leader: departmentConfig.leader,
          parentDepartmentId: departmentConfig.parentDepartmentId,
        })
        .from(departmentConfig)
        .where(
          and(
            eq(departmentConfig.departmentId, currentDepartmentId),
            eq(departmentConfig.isActive, true),
          ),
        )
        .limit(1);
      const row:
        | { leader: string; parentDepartmentId: string | null }
        | undefined = rows[0];
      if (row === undefined) {
        return null;
      }
      if (row.leader.trim().length > 0) {
        return row.leader;
      }
      currentDepartmentId = row.parentDepartmentId;
    }
    return null;
  }
}

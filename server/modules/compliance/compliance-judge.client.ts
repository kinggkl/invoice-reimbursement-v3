import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  CapabilityService,
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { asc, eq } from 'drizzle-orm';

import { complianceRule } from '@server/database/schema';
import {
  createFallbackPrecheckResult,
  normalizePrecheckResult,
} from './compliance-judge.normalizer';
import type { CrossCheckResult, PrecheckParams } from './cross-check.service';
import type { PrecheckResult } from '@shared/api.interface';

type ComplianceRuleRow = typeof complianceRule.$inferSelect;

interface ComplianceRuleSummary {
  id: string;
  name: string;
  ruleText: string;
  severity: string;
  strictness: string;
  isEnabled: boolean;
  sortOrder: number;
  categories: unknown;
  departmentIds: unknown;
  minAmount: number | null;
  maxAmount: number | null;
}

interface AuditInvoice {
  id: string;
  invoiceNumber: string;
  category: string;
  amount: string;
  invoiceDate: string;
}

interface PluginFailureLog {
  pluginInstanceId: string;
  actionKey: string;
  outputMode: 'unary';
  inputKeys: string[];
  error: string;
  errorStack?: string;
}

interface AuditContext {
  reimbursement: {
    title: string;
    reason: string;
    totalAmount: string;
    departmentId: string;
    departmentName: string;
  };
  invoices: AuditInvoice[];
  complianceRules: string;
  crossCheck: string;
}

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : '未知插件错误';

const markUntrustedField = (
  fieldName: string,
  value: string | number | null,
): string => `【${fieldName}】${value ?? '未提供'}【/${fieldName}】`;

const toNullableNumber = (value: string | null): number | null => {
  if (value === null) {
    return null;
  }
  const numberValue: number = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
};

const mapRule = (row: ComplianceRuleRow): ComplianceRuleSummary => ({
  id: row.id,
  name: row.name,
  ruleText: row.ruleText,
  severity: row.severity,
  strictness: row.strictness,
  isEnabled: row.isEnabled,
  sortOrder: row.sortOrder,
  categories: row.categories,
  departmentIds: row.departmentIds,
  minAmount: toNullableNumber(row.minAmount),
  maxAmount: toNullableNumber(row.maxAmount),
});

@Injectable()
export class ComplianceJudgeClient {
  private readonly logger = new Logger(ComplianceJudgeClient.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    @Inject()
    private readonly capabilityService: CapabilityService,
  ) {}

  async run(
    params: PrecheckParams,
    crossCheck: CrossCheckResult,
  ): Promise<PrecheckResult> {
    const ruleRows: ComplianceRuleRow[] = await this.db
      .select()
      .from(complianceRule)
      .where(eq(complianceRule.isEnabled, true))
      .orderBy(asc(complianceRule.sortOrder));
    const rules: ComplianceRuleSummary[] = ruleRows.map(
      (row: ComplianceRuleRow): ComplianceRuleSummary => mapRule(row),
    );
    const auditContext: AuditContext = {
      reimbursement: {
        title: markUntrustedField('报销标题', params.title),
        reason: markUntrustedField('报销事由', params.reason),
        totalAmount: markUntrustedField('报销总额', params.totalAmount),
        departmentId: markUntrustedField('部门ID', params.departmentId),
        departmentName: markUntrustedField('部门名称', params.departmentName),
      },
      invoices: params.invoices.map(
        (
          invoiceItem: PrecheckParams['invoices'][number],
          index: number,
        ) => ({
          id: markUntrustedField(`发票${index + 1} ID`, invoiceItem.id),
          invoiceNumber: markUntrustedField(
            `发票${index + 1}号码`,
            invoiceItem.invoiceNumber,
          ),
          category: markUntrustedField(
            `发票${index + 1}类别`,
            invoiceItem.category,
          ),
          amount: markUntrustedField(
            `发票${index + 1}金额`,
            invoiceItem.amount,
          ),
          invoiceDate: markUntrustedField(
            `发票${index + 1}日期`,
            invoiceItem.invoiceDate,
          ),
        }),
      ),
      complianceRules: markUntrustedField(
        '合规规则全文',
        JSON.stringify(rules, null, 2),
      ),
      crossCheck: markUntrustedField(
        '交叉验证结果',
        JSON.stringify(crossCheck, null, 2),
      ),
    };

    const pluginInput: { auditContext: string } = {
      auditContext: JSON.stringify(auditContext, null, 2),
    };
    try {
      const result: unknown = await this.capabilityService
        .load('compliance-judge')
        .call('textToJson', pluginInput);
      return normalizePrecheckResult(result, crossCheck.items);
    } catch (error: unknown) {
      const failure: PluginFailureLog = {
        pluginInstanceId: 'compliance-judge',
        actionKey: 'textToJson',
        outputMode: 'unary',
        inputKeys: Object.keys(pluginInput),
        error: getErrorMessage(error),
        errorStack: error instanceof Error ? error.stack : undefined,
      };
      this.logger.warn(JSON.stringify(failure));
      return createFallbackPrecheckResult();
    }
  }
}

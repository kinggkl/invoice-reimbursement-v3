import { Inject, Injectable } from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  and,
  count,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  lt,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  APP_ROLES,
  INVOICE_CATEGORIES,
  type AnomalyItem,
  type AnomalyListResponse,
  type CategoryStat,
  type DashboardStatsResponse,
  type InvoiceCategory,
  type MonthlyTrendPoint,
  type NavCountsResponse,
} from '@shared/api.interface';
import {
  appConfig,
  approvalStep,
  invoice,
  reimbursement,
} from '@server/database/schema';

interface UserScope {
  userId: string;
  companyWide: boolean;
}

interface CountRow {
  count: number | string;
}

interface StatusCountRow {
  status: string;
  count: number | string;
}

interface CategoryRow {
  category: string;
  amount: string;
  count: number | string;
}

interface MonthRow {
  month: string;
  amount: string;
}

@Injectable()
export class DashboardService {
  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
  ) {}

  async stats(
    userId: string,
    roles: string[],
  ): Promise<DashboardStatsResponse> {
    const scope: UserScope = this.getScope(userId, roles);
    const now: Date = new Date();
    const monthStart: Date = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonth: Date = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const baseUser: SQL = scope.companyWide
      ? sql`TRUE`
      : eq(reimbursement.createdBy, userId);
    const monthDate: SQL = sql`COALESCE(${reimbursement.approvedAt}, ${reimbursement.submittedAt})`;
    const statusCounts: StatusCountRow[] = await this.db
      .select({ status: reimbursement.status, count: count() })
      .from(reimbursement)
      .where(baseUser)
      .groupBy(reimbursement.status);
    const countByStatus: Record<string, number> = {};
    for (const row of statusCounts) {
      countByStatus[row.status] = Number(row.count);
    }
    const [monthRows, invoiceRows, categoryRows, trendRows, toApprove] =
      await Promise.all([
        this.db
          .select({
            amount: sql<string>`COALESCE(SUM(${reimbursement.totalAmount}), 0)`,
          })
          .from(reimbursement)
          .where(
            and(
              baseUser,
              inArray(reimbursement.status, ['approved', 'processing', 'paid']),
              gte(monthDate, monthStart.toISOString()),
              lt(monthDate, nextMonth.toISOString()),
            ),
          ),
        this.db
          .select({ count: count() })
          .from(invoice)
          .where(scope.companyWide ? sql`TRUE` : eq(invoice.createdBy, userId)),
        this.loadCategoryBreakdown(scope),
        this.loadMonthlyTrend(scope, now),
        this.countToApprove(userId),
      ]);
    const result: DashboardStatsResponse = {
      totalAmountThisMonth: Number(monthRows[0]?.amount ?? 0),
      pendingCount: countByStatus.pending ?? 0,
      approvedCount: countByStatus.approved ?? 0,
      rejectedCount: countByStatus.rejected ?? 0,
      toApproveCount: toApprove,
      invoiceCount: Number(invoiceRows[0]?.count ?? 0),
      categoryBreakdown: categoryRows,
      monthlyTrend: trendRows,
    };
    if (scope.companyWide) {
      const [review, payment] = await Promise.all([
        this.countStatus('approved'),
        this.countStatus('processing'),
      ]);
      result.financePendingReviewCount = review;
      result.financePendingPaymentCount = payment;
    }
    return result;
  }

  async anomalies(
    userId: string,
    roles: string[],
  ): Promise<AnomalyListResponse> {
    const scope: UserScope = this.getScope(userId, roles);
    const [threshold, reminderDays] = await Promise.all([
      this.getConfigNumber('large_amount_threshold', 10000),
      this.getConfigNumber('reminder_days', 3),
    ]);
    const now: Date = new Date();
    const staleAt: Date = new Date(
      now.getTime() - reminderDays * 24 * 60 * 60 * 1000,
    );
    const base: SQL = scope.companyWide
      ? sql`TRUE`
      : eq(reimbursement.createdBy, userId);
    const items: AnomalyItem[] = [];
    const activeCurrentOccupancy: SQL = sql`EXISTS (
      SELECT 1 FROM invoice ci
      WHERE ci.id = ${invoice.id}
        AND ci.reimbursement_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM reimbursement cr
          WHERE cr.id = ci.reimbursement_id
            AND cr.status NOT IN (
              'paid', 'rejected', 'finance_returned', 'withdrawn'
            )
        )
    )`;
    const duplicateCurrentOccupancy: SQL = sql`EXISTS (
      SELECT 1 FROM invoice si
      WHERE si.invoice_number = ${invoice.invoiceNumber}
        AND si.reimbursement_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM reimbursement sr
          WHERE sr.id = si.reimbursement_id
            AND sr.status NOT IN (
              'paid', 'rejected', 'finance_returned', 'withdrawn'
            )
        )
      GROUP BY si.invoice_number
      HAVING COUNT(*) >= 2
    )`;
    const latestAssociationMismatch: SQL = sql`EXISTS (
      SELECT 1 FROM reimbursement_invoice li
      WHERE li.invoice_id = ${invoice.id}
        AND li.reimbursement_id IS DISTINCT FROM ${invoice.reimbursementId}
    )`;
    const duplicateInvoiceRows = await this.db
      .select({
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        reimbursementId: invoice.reimbursementId,
      })
      .from(invoice)
      .where(
        and(
          scope.companyWide ? sql`TRUE` : eq(invoice.createdBy, userId),
          sql`${invoice.reimbursementId} IS NOT NULL`,
          or(
            and(activeCurrentOccupancy, duplicateCurrentOccupancy),
            latestAssociationMismatch,
          ) as SQL,
        ),
      );
    for (const row of duplicateInvoiceRows) {
      items.push({
        code: 'duplicate_invoice',
        severity: 'error',
        title: '发票重复使用',
        detail: `发票 ${row.invoiceNumber} 已被其他报销单占用`,
        reimbursementId: row.reimbursementId,
        invoiceId: row.invoiceId,
      });
    }
    const largeRows = await this.db
      .select({ id: reimbursement.id, amount: reimbursement.totalAmount })
      .from(reimbursement)
      .where(
        and(
          base,
          sql`${reimbursement.totalAmount}::numeric >= ${threshold}`,
          sql`${reimbursement.status} NOT IN ('paid', 'rejected', 'finance_returned', 'withdrawn')`,
        ),
      );
    for (const row of largeRows) {
      items.push({
        code: 'large_amount',
        severity: 'warn',
        title: '大额报销提醒',
        detail: `报销金额 ${Number(row.amount).toFixed(2)} 元，超过 ${threshold} 元阈值`,
        reimbursementId: row.id,
        invoiceId: null,
      });
    }
    const staleRows = await this.db
      .select({ id: reimbursement.id })
      .from(reimbursement)
      .where(
        and(
          base,
          eq(reimbursement.status, 'pending'),
          lte(reimbursement.submittedAt, sql`${staleAt.toISOString()}`),
        ),
      );
    for (const row of staleRows) {
      items.push({
        code: 'stale_approval',
        severity: 'warn',
        title: '审批滞留',
        detail: `审批已超过 ${reminderDays} 天未处理`,
        reimbursementId: row.id,
        invoiceId: null,
      });
    }
    const riskRows = await this.db
      .select({ id: reimbursement.id })
      .from(reimbursement)
      .where(
        and(
          base,
          eq(reimbursement.precheckRiskLevel, 'high'),
          sql`${reimbursement.status} NOT IN ('paid', 'rejected', 'finance_returned', 'withdrawn')`,
        ),
      );
    for (const row of riskRows) {
      items.push({
        code: 'high_risk_precheck',
        severity: 'warn',
        title: '高风险预审',
        detail: '预审风险等级为高，请人工复核',
        reimbursementId: row.id,
        invoiceId: null,
      });
    }
    return { items };
  }

  async navCounts(userId: string, roles: string[]): Promise<NavCountsResponse> {
    const toApproveCount: number = await this.countToApprove(userId);
    const financeQueueCount: number = this.getScope(userId, roles).companyWide
      ? (await this.countStatus('approved')) +
        (await this.countStatus('processing'))
      : 0;
    return { toApproveCount, financeQueueCount };
  }

  private async loadCategoryBreakdown(
    scope: UserScope,
  ): Promise<CategoryStat[]> {
    const conditions: SQL[] = [
      scope.companyWide ? sql`TRUE` : eq(invoice.createdBy, scope.userId),
      or(
        isNull(invoice.reimbursementId),
        sql`${invoice.reimbursementId} IN (
          SELECT id FROM reimbursement
          WHERE status IN ('pending', 'approved', 'processing')
        )`,
      ) as SQL,
    ];
    const rows: CategoryRow[] = await this.db
      .select({
        category: invoice.category,
        amount: sql<string>`COALESCE(SUM(${invoice.amount}), 0)`,
        count: count(),
      })
      .from(invoice)
      .where(and(...conditions))
      .groupBy(invoice.category);
    return rows.map(
      (row: CategoryRow): CategoryStat => ({
        category: this.normalizeCategory(row.category),
        amount: Number(row.amount),
        count: Number(row.count),
      }),
    );
  }

  private async loadMonthlyTrend(
    scope: UserScope,
    now: Date,
  ): Promise<MonthlyTrendPoint[]> {
    const start: Date = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const dateColumn: SQL = sql`COALESCE(${reimbursement.approvedAt}, ${reimbursement.submittedAt})`;
    const rows: MonthRow[] = await this.db
      .select({
        month: sql<string>`TO_CHAR(${dateColumn} AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM')`,
        amount: sql<string>`COALESCE(SUM(${reimbursement.totalAmount}), 0)`,
      })
      .from(reimbursement)
      .where(
        and(
          scope.companyWide
            ? sql`TRUE`
            : eq(reimbursement.createdBy, scope.userId),
          inArray(reimbursement.status, ['approved', 'processing', 'paid']),
          gte(dateColumn, start.toISOString()),
        ),
      )
      .groupBy(
        sql`TO_CHAR(${dateColumn} AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM')`,
      )
      .orderBy(
        sql`TO_CHAR(${dateColumn} AT TIME ZONE 'Asia/Shanghai', 'YYYY-MM')`,
      );
    const amounts: Map<string, number> = new Map<string, number>();
    for (const row of rows) amounts.set(row.month, Number(row.amount));
    return Array.from({ length: 6 }, (_, index: number): MonthlyTrendPoint => {
      const date: Date = new Date(
        now.getFullYear(),
        now.getMonth() - 5 + index,
        1,
      );
      const month: string = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      return { month, amount: amounts.get(month) ?? 0 };
    });
  }

  private async countToApprove(userId: string): Promise<number> {
    const rows: CountRow[] = await this.db
      .select({ count: count() })
      .from(approvalStep)
      .innerJoin(
        reimbursement,
        eq(reimbursement.id, approvalStep.reimbursementId),
      )
      .where(
        and(
          eq(approvalStep.approver, userId),
          eq(approvalStep.status, 'pending'),
          eq(reimbursement.status, 'pending'),
          eq(approvalStep.stepOrder, reimbursement.currentStepOrder),
        ),
      );
    return Number(rows[0]?.count ?? 0);
  }

  private async countStatus(status: string): Promise<number> {
    const rows: CountRow[] = await this.db
      .select({ count: count() })
      .from(reimbursement)
      .where(eq(reimbursement.status, status));
    return Number(rows[0]?.count ?? 0);
  }

  private async getConfigNumber(
    key: string,
    fallback: number,
  ): Promise<number> {
    const rows: Array<{ value: string }> = await this.db
      .select({ value: appConfig.configValue })
      .from(appConfig)
      .where(eq(appConfig.configKey, key))
      .limit(1);
    const value: number = Number(rows[0]?.value);
    return Number.isFinite(value) ? value : fallback;
  }

  private getScope(userId: string, roles: string[]): UserScope {
    return {
      userId,
      companyWide:
        roles.includes(APP_ROLES.finance) || roles.includes(APP_ROLES.admin),
    };
  }

  private normalizeCategory(value: string): InvoiceCategory {
    return INVOICE_CATEGORIES.includes(value as InvoiceCategory)
      ? (value as InvoiceCategory)
      : 'other';
  }
}

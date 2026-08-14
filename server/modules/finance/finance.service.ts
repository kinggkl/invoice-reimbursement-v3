import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, count, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import {
  type FinanceQueueCountsResponse,
  type FinanceQueueQuery,
  type PaymentAction,
  type ReimbursementDetail,
  type ReimbursementListResponse,
} from '@shared/api.interface';
import {
  approvalStep,
  invoice,
  paymentRecord,
  reimbursement,
  reimbursementInvoice,
} from '@server/database/schema';
import { NotificationsService } from '../notifications/notifications.service';
import {
  mapReimbursementDetailRows,
  mapReimbursementRow,
  type ReimbursementRow,
} from '../reimbursements/reimbursements.mapper';
import type { FinanceMarkPaidDto as FinanceMarkPaidInput } from './dto/finance-action.dto';
import type { FinanceReturnDto as FinanceReturnInput } from './dto/finance-action.dto';
import type { FinanceReviewPassDto as FinanceReviewPassInput } from './dto/finance-action.dto';

@Injectable()
export class FinanceService {
  private readonly logger = new Logger(FinanceService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly notificationsService: NotificationsService,
  ) {}

  async queue(query: FinanceQueueQuery): Promise<ReimbursementListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    this.validatePagination(page, pageSize);
    const conditions: SQL[] = [eq(reimbursement.status, query.status)];
    if (query.precheckConclusion !== undefined) {
      conditions.push(
        eq(reimbursement.precheckConclusion, query.precheckConclusion),
      );
    }
    if (query.precheckRiskLevel !== undefined) {
      conditions.push(
        eq(reimbursement.precheckRiskLevel, query.precheckRiskLevel),
      );
    }
    const where: SQL = and(...conditions);
    const orderBy =
      (query.sortByRisk ?? true) && query.status === 'approved'
        ? [
            sql`CASE ${reimbursement.precheckRiskLevel}
              WHEN 'high' THEN 3 WHEN 'medium' THEN 2 WHEN 'low' THEN 1
              ELSE 0 END DESC`,
            desc(reimbursement.createdAt),
          ]
        : [desc(reimbursement.createdAt)];
    const rows: ReimbursementRow[] = await this.db
      .select()
      .from(reimbursement)
      .where(where)
      .orderBy(...orderBy)
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const totalRows: Array<{ count: number | string }> = await this.db
      .select({ count: count() })
      .from(reimbursement)
      .where(where);
    return {
      items: rows.map((row: ReimbursementRow) => mapReimbursementRow(row)),
      total: Number(totalRows[0]?.count ?? 0),
      page,
      pageSize,
    };
  }

  async counts(): Promise<FinanceQueueCountsResponse> {
    const rows: Array<{ status: string; count: number | string }> =
      await this.db
        .select({ status: reimbursement.status, count: count() })
        .from(reimbursement)
        .where(
          inArray(reimbursement.status, [
            'approved',
            'processing',
            'paid',
            'finance_returned',
          ]),
        )
        .groupBy(reimbursement.status);
    const values: Record<string, number> = {};
    for (const row of rows) {
      values[row.status] = Number(row.count);
    }
    return {
      approved: values.approved ?? 0,
      processing: values.processing ?? 0,
      paid: values.paid ?? 0,
      financeReturned: values.finance_returned ?? 0,
    };
  }

  async reviewPass(
    id: string,
    dto: FinanceReviewPassInput,
    operator: string,
  ): Promise<ReimbursementDetail> {
    const updated: (typeof reimbursement.$inferSelect)[] = await this.db
      .update(reimbursement)
      .set({ status: 'processing' })
      .where(
        and(eq(reimbursement.id, id), eq(reimbursement.status, 'approved')),
      )
      .returning();
    if (updated.length === 0) {
      throw new ConflictException('报销单状态已变化，无法复核通过');
    }
    await this.writeRecord(id, 'review_pass', operator, dto.comment);
    await this.notificationsService.notify('报销单已进入财务处理', `报销单 ${id} 已复核通过`);
    return this.getDetail(id);
  }

  async returnToSubmitter(
    id: string,
    dto: FinanceReturnInput,
    operator: string,
  ): Promise<ReimbursementDetail> {
    if (dto.comment.trim().length === 0) {
      throw new BadRequestException('退回原因不能为空');
    }
    const updated: (typeof reimbursement.$inferSelect)[] = await this.db
      .update(reimbursement)
      .set({ status: 'finance_returned', finishedAt: new Date() })
      .where(
        and(eq(reimbursement.id, id), eq(reimbursement.status, 'approved')),
      )
      .returning();
    if (updated.length === 0) {
      throw new ConflictException('报销单状态已变化，无法退回');
    }
    await this.db
      .update(invoice)
      .set({ reimbursementId: null })
      .where(eq(invoice.reimbursementId, id));
    await this.writeRecord(id, 'return', operator, dto.comment);
    await this.notificationsService.notify('报销单已被财务退回', `报销单 ${id}：${dto.comment}`);
    return this.getDetail(id);
  }

  async markPaid(
    id: string,
    dto: FinanceMarkPaidInput,
    operator: string,
  ): Promise<ReimbursementDetail> {
    if (dto.paymentMethod.trim().length === 0) {
      throw new BadRequestException('支付方式不能为空');
    }
    const now: Date = new Date();
    const updated: (typeof reimbursement.$inferSelect)[] = await this.db
      .update(reimbursement)
      .set({ status: 'paid', paidAt: now, finishedAt: now })
      .where(
        and(eq(reimbursement.id, id), eq(reimbursement.status, 'processing')),
      )
      .returning();
    if (updated.length === 0) {
      throw new ConflictException('报销单状态已变化，无法确认打款');
    }
    await this.writeRecord(
      id,
      'paid',
      operator,
      undefined,
      dto.paymentMethod,
      dto.paymentRef,
    );
    await this.notificationsService.notify('报销单已完成打款', `报销单 ${id} 已打款`);
    return this.getDetail(id);
  }

  private async writeRecord(
    reimbursementId: string,
    action: PaymentAction,
    operator: string,
    comment?: string,
    paymentMethod?: string,
    paymentRef?: string,
  ): Promise<void> {
    let lastError: unknown;
    for (let attempt: number = 0; attempt < 3; attempt += 1) {
      try {
        await this.db.insert(paymentRecord).values({
          reimbursementId,
          action,
          operator,
          comment: comment ?? null,
          paymentMethod: paymentMethod ?? null,
          paymentRef: paymentRef ?? null,
        });
        return;
      } catch (error: unknown) {
        lastError = error;
        if (attempt < 2) {
          await this.delay(50);
        }
      }
    }
    const message: string =
      lastError instanceof Error
        ? lastError.stack ?? lastError.message
        : String(lastError);
    this.logger.error(
      `支付记录缺失：报销单 ${reimbursementId}，动作 ${action}，已重试 2 次：${message}`,
    );
  }

  private async delay(milliseconds: number): Promise<void> {
    await new Promise<void>((resolve: () => void): void => {
      setTimeout(resolve, milliseconds);
    });
  }

  private async getDetail(id: string): Promise<ReimbursementDetail> {
    const rows: ReimbursementRow[] = await this.db
      .select()
      .from(reimbursement)
      .where(eq(reimbursement.id, id))
      .limit(1);
    const row: ReimbursementRow | undefined = rows[0];
    if (row === undefined) {
      throw new NotFoundException('报销单不存在');
    }
    const [invoiceRelations, approvalSteps, paymentRecords] = await Promise.all(
      [
        this.db
          .select({ invoice })
          .from(reimbursementInvoice)
          .innerJoin(invoice, eq(invoice.id, reimbursementInvoice.invoiceId))
          .where(eq(reimbursementInvoice.reimbursementId, id)),
        this.db
          .select()
          .from(approvalStep)
          .where(eq(approvalStep.reimbursementId, id))
          .orderBy(asc(approvalStep.stepOrder)),
        this.db
          .select()
          .from(paymentRecord)
          .where(eq(paymentRecord.reimbursementId, id))
          .orderBy(asc(paymentRecord.actedAt)),
      ],
    );
    return mapReimbursementDetailRows({
      reimbursement: row,
      invoices: invoiceRelations.map(
        (relation: { invoice: typeof invoice.$inferSelect }) =>
          relation.invoice,
      ),
      approvalSteps,
      paymentRecords,
    });
  }

  private validatePagination(page: number, pageSize: number): void {
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      !Number.isInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 50
    ) {
      throw new BadRequestException('分页参数不合法');
    }
  }
}

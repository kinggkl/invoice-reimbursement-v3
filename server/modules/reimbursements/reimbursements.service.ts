import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  type PostgresJsDatabase,
} from '@lark-apaas/fullstack-nestjs-core';
import {
  INVOICE_CATEGORIES,
  APP_ROLES,
  RESUBMITTABLE_STATUSES,
  REIMBURSEMENT_STATUSES,
  type ApprovalAction,
  type ApprovalStepStatus,
  type ApprovalActionDto as ApprovalActionContract,
  type InvoiceCategory,
  type PreviewChainResponse,
  type PrecheckResult,
  type ReimbursementDetail,
  type ReimbursementListQuery,
  type ReimbursementListResponse,
  type ReimbursementStatus,
  type SmartSubmitDto as SmartSubmitContract,
} from '@shared/api.interface';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  inArray,
  isNull,
  sql,
} from 'drizzle-orm';
import type { SQL, SQLWrapper } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';

import {
  approvalStep,
  departmentConfig,
  invoice,
  reimbursement,
  reimbursementInvoice,
  paymentRecord,
} from '@server/database/schema';
import { ComplianceService } from '../compliance/compliance.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { PrecheckParams } from '../compliance/cross-check.service';
import type { InvoiceRow } from '../invoices/invoices.mapper';
import {
  mapReimbursementDetailRows,
  mapReimbursementRow,
  type ApprovalStepRow,
  type PaymentRecordRow,
  type ReimbursementRow,
} from './reimbursements.mapper';
import {
  RuleEngineService,
  type MatchedApprovalRule,
  type RuleEngineInput,
  type ResolvedApprovalStep,
} from './rule-engine.service';

interface InvoiceRelationRow {
  invoice: InvoiceRow;
}

interface InvoiceSummary {
  count: number;
  maxAmount: number | undefined;
}

interface AuthScope {
  userId: string;
  roles: string[];
}

const isReimbursementStatus = (value: string): value is ReimbursementStatus =>
  REIMBURSEMENT_STATUSES.includes(value as ReimbursementStatus);

const toCategory = (value: string): InvoiceCategory =>
  INVOICE_CATEGORIES.includes(value as InvoiceCategory)
    ? (value as InvoiceCategory)
    : 'other';

const uuidArrayCondition = (column: SQLWrapper, ids: string[]): SQL =>
  sql`(${sql.join(
    ids.map((id: string): SQL => sql`${column} = ${id}`),
    sql` OR `,
  )})`;

@Injectable()
export class ReimbursementsService {
  private readonly logger = new Logger(ReimbursementsService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly complianceService: ComplianceService,
    private readonly notificationsService: NotificationsService,
    private readonly ruleEngineService: RuleEngineService,
  ) {}

  async list(
    query: ReimbursementListQuery,
    scope: AuthScope,
  ): Promise<ReimbursementListResponse> {
    const page: number = query.page ?? 1;
    const pageSize: number = query.pageSize ?? 20;
    this.validatePagination(page, pageSize);

    const conditions: SQL[] = [
      query.scope === 'mine'
        ? eq(reimbursement.createdBy, scope.userId)
        : and(
            eq(reimbursement.status, 'pending'),
            exists(
              this.db
                .select({ id: approvalStep.id })
                .from(approvalStep)
                .where(
                  and(
                    eq(approvalStep.reimbursementId, reimbursement.id),
                    eq(approvalStep.approver, scope.userId),
                    eq(approvalStep.status, 'pending'),
                    eq(approvalStep.stepOrder, reimbursement.currentStepOrder),
                  ),
                ),
            ),
          ),
    ];
    const statuses: ReimbursementStatus[] = this.getStatuses(query);
    if (statuses.length > 0) {
      conditions.push(inArray(reimbursement.status, statuses));
    }
    const where: SQL | undefined = and(...conditions);

    const rows: ReimbursementRow[] = await this.db
      .select()
      .from(reimbursement)
      .where(where)
      .orderBy(desc(reimbursement.createdAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const totalRows: Array<{ count: number | string }> = await this.db
      .select({ count: count() })
      .from(reimbursement)
      .where(where);
    const totalRow: { count: number | string } | undefined = totalRows[0];
    const summaries: Map<string, InvoiceSummary> =
      await this.loadSummaries(rows);

    return {
      items: rows.map((row: ReimbursementRow) => {
        const summary: InvoiceSummary | undefined = summaries.get(row.id);
        return mapReimbursementRow(row, {
          invoiceCount: summary?.count ?? 0,
          maxInvoiceAmount: summary?.maxAmount,
        });
      }),
      total: totalRow === undefined ? 0 : Number(totalRow.count),
      page,
      pageSize,
    };
  }

  async previewChain(input: RuleEngineInput): Promise<PreviewChainResponse> {
    return this.ruleEngineService.previewChain(input);
  }

  async getDetail(id: string, scope: AuthScope): Promise<ReimbursementDetail> {
    const row: ReimbursementRow = await this.getReimbursementRow(id);
    const allowed: boolean = await this.hasDetailAccess(row, scope);
    if (!allowed) {
      throw new ForbiddenException('无权查看该报销单');
    }
    return this.getMappedDetail(row);
  }

  async smartSubmit(
    dto: SmartSubmitContract,
    userId: string,
  ): Promise<ReimbursementDetail> {
    this.validateInvoiceIds(dto.existingInvoiceIds);
    await this.validateResubmission(dto.resubmittedFromId, userId);

    const invoiceRows: InvoiceRow[] = await this.loadSubmitInvoices(
      dto.existingInvoiceIds,
      userId,
    );
    const departmentRows: Array<{ departmentId: string }> = await this.db
      .select({ departmentId: departmentConfig.departmentId })
      .from(departmentConfig)
      .where(
        and(
          eq(departmentConfig.departmentId, dto.departmentId),
          eq(departmentConfig.isActive, true),
        ),
      )
      .limit(1);
    if (departmentRows[0] === undefined) {
      throw new BadRequestException('部门不存在或未启用');
    }

    const totalAmount: number = invoiceRows.reduce(
      (sumAmount: number, row: InvoiceRow): number =>
        sumAmount + Number(row.amount),
      0,
    );
    if (!Number.isFinite(totalAmount)) {
      throw new BadRequestException('发票金额不合法');
    }
    const categoryAmounts: Partial<Record<InvoiceCategory, number>> = {};
    for (const row of invoiceRows) {
      const category: InvoiceCategory = toCategory(row.category);
      categoryAmounts[category] =
        (categoryAmounts[category] ?? 0) + Number(row.amount);
    }

    const precheckParams: PrecheckParams = {
      title: dto.title,
      reason: dto.reason ?? null,
      totalAmount,
      departmentId: dto.departmentId,
      departmentName: dto.departmentName,
      invoices: invoiceRows.map((row: InvoiceRow) => ({
        id: row.id,
        invoiceNumber: row.invoiceNumber,
        category: row.category,
        amount: Number(row.amount),
        invoiceDate:
          row.invoiceDate === null ? null : row.invoiceDate.toISOString(),
      })),
    };
    const precheck: PrecheckResult =
      await this.complianceService.runPrecheck(precheckParams);
    const matchedRule: MatchedApprovalRule =
      await this.ruleEngineService.resolveForSubmit({
        totalAmount,
        categoryAmounts,
        departmentId: dto.departmentId,
      });
    if (matchedRule.steps.length === 0) {
      throw new BadRequestException('审批规则未配置审批人');
    }

    const reimbursementId: string = randomUUID();
    const submittedAt: Date = new Date();
    const reimbursementValues: typeof reimbursement.$inferInsert = {
      id: reimbursementId,
      title: dto.title,
      reason: dto.reason ?? null,
      totalAmount: String(totalAmount),
      status: 'pending',
      currentStepOrder: 1,
      submittedAt,
      departmentId: dto.departmentId,
      departmentName: dto.departmentName,
      appliedRuleId: matchedRule.ruleId,
      appliedRuleName: matchedRule.ruleName,
      resubmittedFromId: dto.resubmittedFromId ?? null,
      precheckResult: precheck,
      precheckConclusion: precheck.conclusion,
      precheckRiskLevel: precheck.riskLevel,
      createdBy: userId,
    };

    try {
      await this.db.insert(reimbursement).values(reimbursementValues);
      const claimedRows: Array<{ id: string }> = await this.db
        .update(invoice)
        .set({ reimbursementId })
        .where(
          and(
            uuidArrayCondition(invoice.id, dto.existingInvoiceIds),
            isNull(invoice.reimbursementId),
          ),
        )
        .returning({ id: invoice.id });
      if (claimedRows.length !== dto.existingInvoiceIds.length) {
        throw new ConflictException('发票已被其他报销单占用');
      }

      await this.db.insert(reimbursementInvoice).values(
        dto.existingInvoiceIds.map(
          (invoiceId: string): typeof reimbursementInvoice.$inferInsert => ({
            reimbursementId,
            invoiceId,
            createdBy: userId,
          }),
        ),
      );
      await this.db.insert(approvalStep).values(
        matchedRule.steps.map(
          (
            step: ResolvedApprovalStep,
            index: number,
          ): typeof approvalStep.$inferInsert => ({
            reimbursementId,
            stepOrder: index + 1,
            approver: step.userId,
            status: 'pending',
            createdBy: userId,
          }),
        ),
      );
      const createdRow: ReimbursementRow =
        await this.getReimbursementRow(reimbursementId);
      const detail: ReimbursementDetail = await this.getMappedDetail(createdRow);
      await this.notificationsService.notify(
        '报销单已提交',
        `报销单 ${reimbursementId} 已提交审批`,
      );
      return detail;
    } catch (error: unknown) {
      await this.cleanupFailedSubmit(reimbursementId);
      throw error;
    }
  }

  async approve(
    id: string,
    dto: ApprovalActionContract,
    userId: string,
  ): Promise<ReimbursementDetail> {
    return this.handleApprovalActionAndNotify(id, dto.comment, userId, 'approve');
  }

  async reject(
    id: string,
    dto: ApprovalActionContract,
    userId: string,
  ): Promise<ReimbursementDetail> {
    return this.handleApprovalActionAndNotify(id, dto.comment, userId, 'reject');
  }

  private async handleApprovalActionAndNotify(
    id: string,
    comment: string | undefined,
    userId: string,
    action: ApprovalAction,
  ): Promise<ReimbursementDetail> {
    const detail: ReimbursementDetail = await this.handleApprovalAction(id, comment, userId, action);
    await this.notificationsService.notify(action === 'approve' ? '报销单审批通过' : '报销单审批驳回', `报销单 ${id}${comment ? `：${comment}` : ''}`);
    return detail;
  }

  async withdraw(id: string, userId: string): Promise<ReimbursementDetail> {
    const row: ReimbursementRow = await this.getReimbursementRow(id);
    if (row.createdBy !== userId) {
      throw new ForbiddenException('仅提交人可以撤回报销单');
    }
    if (row.status !== 'pending' || row.currentStepOrder === null) {
      throw new ConflictException('当前报销单不允许撤回');
    }
    const steps: ApprovalStepRow[] = await this.loadApprovalSteps(id);
    const firstStep: ApprovalStepRow | undefined = steps[0];
    if (
      firstStep === undefined ||
      firstStep.status !== 'pending' ||
      firstStep.stepOrder !== row.currentStepOrder
    ) {
      throw new ConflictException('报销单已进入审批，无法撤回');
    }

    const finishedAt: Date = new Date();
    const updatedRows: Array<{ id: string }> = await this.db
      .update(reimbursement)
      .set({ status: 'withdrawn', finishedAt })
      .where(
        and(
          eq(reimbursement.id, id),
          eq(reimbursement.createdBy, userId),
          eq(reimbursement.status, 'pending'),
          eq(reimbursement.currentStepOrder, firstStep.stepOrder),
        ),
      )
      .returning({ id: reimbursement.id });
    if (updatedRows.length === 0) {
      throw new ConflictException('报销单状态已变化，请刷新后重试');
    }
    await this.releaseInvoices(id);
    return this.getMappedDetail(await this.getReimbursementRow(id));
  }

  private async handleApprovalAction(
    id: string,
    comment: string | undefined,
    userId: string,
    action: ApprovalAction,
  ): Promise<ReimbursementDetail> {
    const row: ReimbursementRow = await this.getReimbursementRow(id);
    if (row.status !== 'pending' || row.currentStepOrder === null) {
      throw new ConflictException('当前报销单不在审批中');
    }

    const steps: ApprovalStepRow[] = await this.loadApprovalSteps(id);
    const currentStep: ApprovalStepRow | undefined = steps.find(
      (step: ApprovalStepRow): boolean =>
        step.stepOrder === row.currentStepOrder,
    );
    if (
      currentStep === undefined ||
      currentStep.approver !== userId ||
      currentStep.status !== 'pending'
    ) {
      throw new ForbiddenException('当前用户不是该报销单的待审批人');
    }

    const actedAt: Date = new Date();
    const isFinalApproval: boolean =
      action === 'approve' &&
      currentStep.stepOrder >= (steps[steps.length - 1]?.stepOrder ?? 0);
    const nextStepOrder: number =
      action === 'approve' && !isFinalApproval
        ? currentStep.stepOrder + 1
        : currentStep.stepOrder;
    const nextStatus: string =
      action === 'reject'
        ? 'rejected'
        : isFinalApproval
          ? 'approved'
          : 'pending';
    const reimbursementUpdate: Partial<typeof reimbursement.$inferInsert> =
      action === 'reject'
        ? { status: 'rejected', finishedAt: actedAt }
        : isFinalApproval
          ? { status: 'approved', approvedAt: actedAt }
          : { currentStepOrder: nextStepOrder };
    const updatedReimbursementRows: Array<{ id: string }> = await this.db
      .update(reimbursement)
      .set(reimbursementUpdate)
      .where(
        and(
          eq(reimbursement.id, id),
          eq(reimbursement.status, row.status),
          eq(reimbursement.currentStepOrder, currentStep.stepOrder),
        ),
      )
      .returning({ id: reimbursement.id });
    if (updatedReimbursementRows.length === 0) {
      throw new ConflictException('报销单状态已变化，请刷新后重试');
    }

    const stepStatus: ApprovalStepStatus =
      action === 'approve' ? 'approved' : 'rejected';
    const updatedStepRows: Array<{ id: string }> = await this.db
      .update(approvalStep)
      .set({
        status: stepStatus,
        comment: comment ?? null,
        actedAt,
      })
      .where(
        and(
          eq(approvalStep.id, currentStep.id),
          eq(approvalStep.reimbursementId, id),
          eq(approvalStep.approver, userId),
          eq(approvalStep.stepOrder, row.currentStepOrder),
          eq(approvalStep.status, 'pending'),
        ),
      )
      .returning({ id: approvalStep.id });
    if (updatedStepRows.length === 0) {
      await this.compensateApprovalReimbursement(
        id,
        row,
        nextStatus,
        nextStepOrder,
      );
      throw new ConflictException('审批步骤已被其他操作处理');
    }

    if (action === 'reject') {
      await this.releaseInvoices(id);
    }
    return this.getMappedDetail(await this.getReimbursementRow(id));
  }

  private async compensateApprovalReimbursement(
    id: string,
    originalRow: ReimbursementRow,
    nextStatus: string,
    nextStepOrder: number,
  ): Promise<void> {
    try {
      const compensatedRows: Array<{ id: string }> = await this.db
        .update(reimbursement)
        .set({
          status: originalRow.status,
          currentStepOrder: originalRow.currentStepOrder,
          approvedAt: originalRow.approvedAt,
          finishedAt: originalRow.finishedAt,
        })
        .where(
          and(
            eq(reimbursement.id, id),
            eq(reimbursement.status, nextStatus),
            eq(reimbursement.currentStepOrder, nextStepOrder),
          ),
        )
        .returning({ id: reimbursement.id });
      if (compensatedRows.length === 0) {
        this.logger.warn(`审批步骤更新失败，报销单 ${id} 状态补偿未命中`);
      }
    } catch (error: unknown) {
      const message: string =
        error instanceof Error ? error.stack ?? error.message : String(error);
      this.logger.warn(`审批步骤更新失败，报销单 ${id} 状态补偿失败：${message}`);
    }
  }

  private async getReimbursementRow(id: string): Promise<ReimbursementRow> {
    const rows: ReimbursementRow[] = await this.db
      .select()
      .from(reimbursement)
      .where(eq(reimbursement.id, id))
      .limit(1);
    const row: ReimbursementRow | undefined = rows[0];
    if (row === undefined) {
      throw new NotFoundException('报销单不存在');
    }
    return row;
  }

  private async getMappedDetail(
    row: ReimbursementRow,
  ): Promise<ReimbursementDetail> {
    const [invoiceRelations, approvalSteps, paymentRecords] = await Promise.all(
      [
        this.db
          .select({ invoice })
          .from(reimbursementInvoice)
          .innerJoin(invoice, eq(invoice.id, reimbursementInvoice.invoiceId))
          .where(eq(reimbursementInvoice.reimbursementId, row.id)),
        this.loadApprovalSteps(row.id),
        this.db
          .select()
          .from(paymentRecord)
          .where(eq(paymentRecord.reimbursementId, row.id))
          .orderBy(asc(paymentRecord.actedAt)),
      ],
    );
    const relations: InvoiceRelationRow[] = invoiceRelations;
    const invoiceRows: InvoiceRow[] = relations.map(
      (relation: InvoiceRelationRow): InvoiceRow => relation.invoice,
    );
    const paymentRecordRows: PaymentRecordRow[] = paymentRecords;
    return mapReimbursementDetailRows({
      reimbursement: row,
      invoices: invoiceRows,
      approvalSteps,
      paymentRecords: paymentRecordRows,
    });
  }

  private async loadApprovalSteps(id: string): Promise<ApprovalStepRow[]> {
    return this.db
      .select()
      .from(approvalStep)
      .where(eq(approvalStep.reimbursementId, id))
      .orderBy(asc(approvalStep.stepOrder));
  }

  private async hasDetailAccess(
    row: ReimbursementRow,
    scope: AuthScope,
  ): Promise<boolean> {
    if (row.createdBy === scope.userId) {
      return true;
    }
    if (
      scope.roles.includes(APP_ROLES.finance) ||
      scope.roles.includes(APP_ROLES.admin)
    ) {
      return true;
    }

    const steps: ApprovalStepRow[] = await this.loadApprovalSteps(row.id);
    if (
      steps.some(
        (step: ApprovalStepRow): boolean => step.approver === scope.userId,
      )
    ) {
      return true;
    }
    if (row.departmentId === null) {
      return false;
    }
    const leaderRows: Array<{ id: string }> = await this.db
      .select({ id: departmentConfig.id })
      .from(departmentConfig)
      .where(
        and(
          eq(departmentConfig.departmentId, row.departmentId),
          eq(departmentConfig.leader, scope.userId),
        ),
      )
      .limit(1);
    return leaderRows.length > 0;
  }

  private async loadSubmitInvoices(
    ids: string[],
    userId: string,
  ): Promise<InvoiceRow[]> {
    const rows: InvoiceRow[] = await this.db
      .select()
      .from(invoice)
      .where(uuidArrayCondition(invoice.id, ids));
    if (rows.length !== ids.length) {
      throw new BadRequestException('部分发票不存在');
    }
    for (const row of rows) {
      if (row.createdBy !== userId) {
        throw new ForbiddenException('只能提交本人创建的发票');
      }
      if (row.reimbursementId !== null) {
        throw new ConflictException('发票已被其他报销单占用');
      }
    }
    return rows;
  }

  private async loadSummaries(
    rows: ReimbursementRow[],
  ): Promise<Map<string, InvoiceSummary>> {
    const summaries: Map<string, InvoiceSummary> = new Map<
      string,
      InvoiceSummary
    >();
    if (rows.length === 0) {
      return summaries;
    }
    const ids: string[] = rows.map((row: ReimbursementRow): string => row.id);
    const relationRows: Array<{
      reimbursementId: string;
      amount: string;
    }> = await this.db
      .select({
        reimbursementId: reimbursementInvoice.reimbursementId,
        amount: invoice.amount,
      })
      .from(reimbursementInvoice)
      .innerJoin(invoice, eq(invoice.id, reimbursementInvoice.invoiceId))
      .where(uuidArrayCondition(reimbursementInvoice.reimbursementId, ids));
    for (const relation of relationRows) {
      const amount: number = Number(relation.amount);
      const previous: InvoiceSummary | undefined = summaries.get(
        relation.reimbursementId,
      );
      summaries.set(relation.reimbursementId, {
        count: (previous?.count ?? 0) + 1,
        maxAmount:
          previous?.maxAmount === undefined
            ? amount
            : Math.max(previous.maxAmount, amount),
      });
    }
    return summaries;
  }

  private async validateResubmission(
    id: string | undefined,
    userId: string,
  ): Promise<void> {
    if (id === undefined) {
      return;
    }
    const rows: ReimbursementRow[] = await this.db
      .select()
      .from(reimbursement)
      .where(and(eq(reimbursement.id, id), eq(reimbursement.createdBy, userId)))
      .limit(1);
    const row: ReimbursementRow | undefined = rows[0];
    if (
      row === undefined ||
      !isReimbursementStatus(row.status) ||
      !RESUBMITTABLE_STATUSES.includes(row.status)
    ) {
      throw new BadRequestException('原报销单不属于当前用户或不可重新提交');
    }
  }

  private validateInvoiceIds(ids: string[]): void {
    const uniqueIds: Set<string> = new Set<string>(ids);
    if (ids.length === 0 || uniqueIds.size !== ids.length) {
      throw new BadRequestException('发票列表不能为空且不能重复');
    }
  }

  private getStatuses(query: ReimbursementListQuery): ReimbursementStatus[] {
    const statuses: ReimbursementStatus[] = [
      ...(query.status === undefined ? [] : [query.status]),
      ...(query.statuses ?? []),
    ];
    return Array.from(new Set<ReimbursementStatus>(statuses));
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

  private async releaseInvoices(reimbursementId: string): Promise<void> {
    await this.db
      .update(invoice)
      .set({ reimbursementId: null })
      .where(eq(invoice.reimbursementId, reimbursementId));
  }

  private async cleanupFailedSubmit(reimbursementId: string): Promise<void> {
    try {
      await this.releaseInvoices(reimbursementId);
    } catch (cleanupError: unknown) {
      const message: string =
        cleanupError instanceof Error ? cleanupError.message : '未知清理错误';
      this.logger.warn(`智能组单失败后释放发票失败：${message}`);
    }
    try {
      await this.db
        .delete(approvalStep)
        .where(eq(approvalStep.reimbursementId, reimbursementId));
    } catch (cleanupError: unknown) {
      const message: string =
        cleanupError instanceof Error ? cleanupError.message : '未知清理错误';
      this.logger.warn(`智能组单失败后删除审批步骤失败：${message}`);
    }
    try {
      await this.db
        .delete(reimbursementInvoice)
        .where(eq(reimbursementInvoice.reimbursementId, reimbursementId));
    } catch (cleanupError: unknown) {
      const message: string =
        cleanupError instanceof Error ? cleanupError.message : '未知清理错误';
      this.logger.warn(`智能组单失败后删除发票关联失败：${message}`);
    }
    try {
      await this.db
        .delete(reimbursement)
        .where(eq(reimbursement.id, reimbursementId));
    } catch (cleanupError: unknown) {
      const message: string =
        cleanupError instanceof Error ? cleanupError.message : '未知清理错误';
      this.logger.warn(`智能组单失败后删除报销单失败：${message}`);
    }
  }
}

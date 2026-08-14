import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, asc, desc, eq, max } from 'drizzle-orm';
import { approvalRule } from '@server/database/schema';
import { type ApprovalRule, type ApprovalRuleListResponse, type CreateApprovalRuleDto, type UpdateApprovalRuleDto } from '@shared/api.interface';
import { mapApprovalRule } from './admin.mapper';

@Injectable()
export class ApprovalRulesService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  async list(): Promise<ApprovalRuleListResponse> { const rows = await this.db.select().from(approvalRule).orderBy(asc(approvalRule.priority)); return { items: rows.map(mapApprovalRule) }; }
  async create(dto: CreateApprovalRuleDto): Promise<ApprovalRule> {
    const maxRows: Array<{ value: number | null }> = await this.db.select({ value: max(approvalRule.priority) }).from(approvalRule);
    const rows = await this.db.insert(approvalRule).values({ name: dto.name, priority: (maxRows[0]?.value ?? 0) + 1, isActive: dto.isActive ?? true, isFallback: false, minAmount: dto.minAmount === undefined ? null : String(dto.minAmount), maxAmount: dto.maxAmount === undefined ? null : String(dto.maxAmount), categories: dto.categories ?? null, departmentIds: dto.departmentIds ?? null, approverChain: dto.approverChain }).returning();
    return mapApprovalRule(rows[0]);
  }
  async update(id: string, dto: UpdateApprovalRuleDto): Promise<ApprovalRule> {
    const current = await this.findRow(id);
    const changes: Partial<typeof approvalRule.$inferInsert> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.categories !== undefined) changes.categories = dto.categories;
    if (dto.departmentIds !== undefined) changes.departmentIds = dto.departmentIds;
    if (dto.approverChain !== undefined) changes.approverChain = dto.approverChain;
    if (dto.isActive !== undefined) changes.isActive = dto.isActive;
    if (dto.minAmount !== undefined) changes.minAmount = dto.minAmount === null ? null : String(dto.minAmount);
    if (dto.maxAmount !== undefined) changes.maxAmount = dto.maxAmount === null ? null : String(dto.maxAmount);
    if (current.isFallback && (dto.isActive !== undefined || 'isFallback' in dto)) throw new BadRequestException('兜底规则不可修改启用状态或兜底属性');
    const rows = await this.db.update(approvalRule).set(changes).where(eq(approvalRule.id, id)).returning();
    return mapApprovalRule(rows[0]);
  }
  async reorder(orderedIds: string[]): Promise<ApprovalRuleListResponse> {
    const rows = await this.db.select().from(approvalRule).orderBy(asc(approvalRule.priority));
    if (orderedIds.length !== rows.length || new Set(orderedIds).size !== rows.length || rows.some((row) => !orderedIds.includes(row.id))) throw new BadRequestException('排序规则 ID 不完整');
    const fallback = rows.find((row) => row.isFallback);
    if (fallback !== undefined && orderedIds[orderedIds.length - 1] !== fallback.id) throw new BadRequestException('兜底规则必须位于末位');
    for (let index = 0; index < orderedIds.length; index += 1) await this.db.update(approvalRule).set({ priority: -(index + 1) }).where(eq(approvalRule.id, orderedIds[index]));
    for (let index = 0; index < orderedIds.length; index += 1) await this.db.update(approvalRule).set({ priority: index + 1 }).where(eq(approvalRule.id, orderedIds[index]));
    return this.list();
  }
  private async findRow(id: string): Promise<typeof approvalRule.$inferSelect> { const rows = await this.db.select().from(approvalRule).where(eq(approvalRule.id, id)).limit(1); if (rows[0] === undefined) throw new NotFoundException('审批规则不存在'); return rows[0]; }
}

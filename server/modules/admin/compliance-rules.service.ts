import { Inject, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { asc, eq } from 'drizzle-orm';
import { complianceRule } from '@server/database/schema';
import { type ComplianceRule, type ComplianceRuleListResponse, type CreateComplianceRuleDto, type UpdateComplianceRuleDto } from '@shared/api.interface';
import { mapComplianceRule } from './admin.mapper';
@Injectable()
export class ComplianceRulesService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  async list(): Promise<ComplianceRuleListResponse> { const rows = await this.db.select().from(complianceRule).orderBy(asc(complianceRule.sortOrder)); return { items: rows.map(mapComplianceRule) }; }
  async create(dto: CreateComplianceRuleDto): Promise<ComplianceRule> { const rows = await this.db.insert(complianceRule).values({ name: dto.name, ruleText: dto.ruleText, severity: dto.severity ?? 'warn', strictness: dto.strictness ?? 'normal', isEnabled: dto.isEnabled ?? true, categories: dto.categories ?? null, departmentIds: dto.departmentIds ?? null, minAmount: dto.minAmount === undefined ? null : String(dto.minAmount), maxAmount: dto.maxAmount === undefined ? null : String(dto.maxAmount) }).returning(); return mapComplianceRule(rows[0]); }
  async update(id: string, dto: UpdateComplianceRuleDto): Promise<ComplianceRule> { await this.findRow(id); const changes: Partial<typeof complianceRule.$inferInsert> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.ruleText !== undefined) changes.ruleText = dto.ruleText;
    if (dto.severity !== undefined) changes.severity = dto.severity;
    if (dto.strictness !== undefined) changes.strictness = dto.strictness;
    if (dto.isEnabled !== undefined) changes.isEnabled = dto.isEnabled;
    if (dto.categories !== undefined) changes.categories = dto.categories;
    if (dto.departmentIds !== undefined) changes.departmentIds = dto.departmentIds;
    if (dto.sortOrder !== undefined) changes.sortOrder = dto.sortOrder; if (dto.minAmount !== undefined) changes.minAmount = dto.minAmount === null ? null : String(dto.minAmount); if (dto.maxAmount !== undefined) changes.maxAmount = dto.maxAmount === null ? null : String(dto.maxAmount); const rows = await this.db.update(complianceRule).set(changes).where(eq(complianceRule.id, id)).returning(); return mapComplianceRule(rows[0]); }
  async remove(id: string): Promise<void> { await this.findRow(id); await this.db.delete(complianceRule).where(eq(complianceRule.id, id)); }
  async reorder(ids: string[]): Promise<ComplianceRuleListResponse> { const rows = await this.db.select().from(complianceRule); if (ids.length !== rows.length || new Set(ids).size !== rows.length || rows.some((row) => !ids.includes(row.id))) throw new BadRequestException('排序规则 ID 不完整'); for (let index = 0; index < ids.length; index += 1) await this.db.update(complianceRule).set({ sortOrder: index + 1 }).where(eq(complianceRule.id, ids[index])); return this.list(); }
  private async findRow(id: string): Promise<typeof complianceRule.$inferSelect> { const rows = await this.db.select().from(complianceRule).where(eq(complianceRule.id, id)).limit(1); if (rows[0] === undefined) throw new NotFoundException('合规规则不存在'); return rows[0]; }
}

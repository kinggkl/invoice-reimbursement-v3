import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { desc, eq } from 'drizzle-orm';
import { policyDoc } from '@server/database/schema';
import { type CreatePolicyDocDto, type PolicyDoc, type PolicyDocListResponse, type UpdatePolicyDocDto } from '@shared/api.interface';
import { mapPolicyDoc } from './admin.mapper';
@Injectable()
export class PolicyDocsService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  async list(): Promise<PolicyDocListResponse> { const rows = await this.db.select().from(policyDoc).orderBy(desc(policyDoc.createdAt)); return { items: rows.map(mapPolicyDoc), total: rows.length, page: 1, pageSize: rows.length }; }
  async create(dto: CreatePolicyDocDto): Promise<PolicyDoc> { const rows = await this.db.insert(policyDoc).values({ title: dto.title, content: dto.content, sourceUrl: dto.sourceUrl ?? null, category: dto.category ?? null, isActive: dto.isActive ?? true }).returning(); return mapPolicyDoc(rows[0]); }
  async update(id: string, dto: UpdatePolicyDocDto): Promise<PolicyDoc> { await this.findRow(id); const rows = await this.db.update(policyDoc).set(dto).where(eq(policyDoc.id, id)).returning(); return mapPolicyDoc(rows[0]); }
  async remove(id: string): Promise<void> { await this.findRow(id); await this.db.delete(policyDoc).where(eq(policyDoc.id, id)); }
  private async findRow(id: string): Promise<typeof policyDoc.$inferSelect> { const rows = await this.db.select().from(policyDoc).where(eq(policyDoc.id, id)).limit(1); if (rows[0] === undefined) throw new NotFoundException('政策文档不存在'); return rows[0]; }
}

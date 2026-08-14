import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { and, eq, notInArray } from 'drizzle-orm';
import { approvalRule, complianceRule, departmentConfig, reimbursement } from '@server/database/schema';
import { REIMBURSEMENT_FINAL_STATUSES, type ActiveDepartmentsResponse, type CreateDepartmentConfigDto, type DepartmentConfig, type DepartmentConfigListResponse, type UpdateDepartmentConfigDto } from '@shared/api.interface';
import { mapDepartment } from './admin.mapper';

const hasDepartment = (value: unknown, id: string): boolean => Array.isArray(value) && value.some((item: unknown): boolean => item === id);
@Injectable()
export class DepartmentConfigsService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  async list(): Promise<DepartmentConfigListResponse> { const rows = await this.db.select().from(departmentConfig); return { items: rows.map(mapDepartment) }; }
  async active(): Promise<ActiveDepartmentsResponse> { const rows = await this.db.select({ departmentId: departmentConfig.departmentId, departmentName: departmentConfig.departmentName }).from(departmentConfig).where(eq(departmentConfig.isActive, true)); return { items: rows }; }
  async create(dto: CreateDepartmentConfigDto): Promise<DepartmentConfig> { const rows = await this.db.insert(departmentConfig).values({ departmentId: dto.departmentId, openDepartmentId: dto.openDepartmentId ?? null, departmentName: dto.departmentName, leader: dto.leaderId, parentDepartmentId: dto.parentDepartmentId ?? null }).returning(); return mapDepartment(rows[0]); }
  async update(id: string, dto: UpdateDepartmentConfigDto): Promise<DepartmentConfig> { await this.findRow(id); const changes: Partial<typeof departmentConfig.$inferInsert> = {};
    if (dto.departmentName !== undefined) changes.departmentName = dto.departmentName;
    if (dto.openDepartmentId !== undefined) changes.openDepartmentId = dto.openDepartmentId;
    if (dto.leaderId !== undefined) changes.leader = dto.leaderId;
    if (dto.parentDepartmentId !== undefined) changes.parentDepartmentId = dto.parentDepartmentId;
    if (dto.isActive !== undefined) changes.isActive = dto.isActive;
    const rows = await this.db.update(departmentConfig).set(changes).where(eq(departmentConfig.id, id)).returning(); return mapDepartment(rows[0]); }
  async remove(id: string): Promise<void> { const row = await this.findRow(id); const refs = await this.db.select({ id: reimbursement.id }).from(reimbursement).where(and(eq(reimbursement.departmentId, row.departmentId), notInArray(reimbursement.status, REIMBURSEMENT_FINAL_STATUSES))).limit(1); if (refs.length > 0) throw new ConflictException('部门仍被非终态报销单引用'); const approvals = await this.db.select({ departmentIds: approvalRule.departmentIds }).from(approvalRule).where(eq(approvalRule.isActive, true)); const compliances = await this.db.select({ departmentIds: complianceRule.departmentIds }).from(complianceRule).where(eq(complianceRule.isEnabled, true)); if (approvals.some((item) => hasDepartment(item.departmentIds, row.departmentId)) || compliances.some((item) => hasDepartment(item.departmentIds, row.departmentId))) throw new ConflictException('部门仍被启用规则引用'); await this.db.delete(departmentConfig).where(eq(departmentConfig.id, id)); }
  private async findRow(id: string): Promise<typeof departmentConfig.$inferSelect> { const rows = await this.db.select().from(departmentConfig).where(eq(departmentConfig.id, id)).limit(1); if (rows[0] === undefined) throw new NotFoundException('部门配置不存在'); return rows[0]; }
}

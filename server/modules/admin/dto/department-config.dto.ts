import type { CreateDepartmentConfigDto, UpdateDepartmentConfigDto } from '@shared/api.interface';
export class CreateDepartmentConfigInput implements CreateDepartmentConfigDto { departmentId!: string; openDepartmentId?: string; departmentName!: string; leaderId!: string; parentDepartmentId?: string; }
export class UpdateDepartmentConfigInput implements UpdateDepartmentConfigDto { departmentName?: string; openDepartmentId?: string; leaderId?: string; parentDepartmentId?: string | null; isActive?: boolean; }

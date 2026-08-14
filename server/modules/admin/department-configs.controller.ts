import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { ALL_APP_ROLES, APP_ROLES, type ActiveDepartmentsResponse, type DepartmentConfig, type DepartmentConfigListResponse } from '@shared/api.interface';
import { DepartmentConfigsService } from './department-configs.service';
import { CreateDepartmentConfigInput, UpdateDepartmentConfigInput } from './dto/department-config.dto';
@Controller('api/admin/departments')
export class DepartmentConfigsController { constructor(private readonly service: DepartmentConfigsService) {} @CanRole([APP_ROLES.admin]) @Get() list(): Promise<DepartmentConfigListResponse> { return this.service.list(); } @CanRole(ALL_APP_ROLES) @Get('active') active(): Promise<ActiveDepartmentsResponse> { return this.service.active(); } @CanRole([APP_ROLES.admin]) @NeedLogin() @Post() create(@Body() dto: CreateDepartmentConfigInput): Promise<DepartmentConfig> { return this.service.create(dto); } @CanRole([APP_ROLES.admin]) @NeedLogin() @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateDepartmentConfigInput): Promise<DepartmentConfig> { return this.service.update(id, dto); } @CanRole([APP_ROLES.admin]) @NeedLogin() @Delete(':id') async remove(@Param('id') id: string): Promise<void> { await this.service.remove(id); } }

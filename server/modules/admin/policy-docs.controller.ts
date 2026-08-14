import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { APP_ROLES, type PolicyDoc, type PolicyDocListResponse } from '@shared/api.interface';
import { PolicyDocsService } from './policy-docs.service';
import { CreatePolicyDocInput, UpdatePolicyDocInput } from './dto/policy-doc.dto';
@Controller('api/admin/policy-docs')
export class PolicyDocsController { constructor(private readonly service: PolicyDocsService) {} @CanRole([APP_ROLES.admin]) @Get() list(): Promise<PolicyDocListResponse> { return this.service.list(); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Post() create(@Body() dto: CreatePolicyDocInput): Promise<PolicyDoc> { return this.service.create(dto); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdatePolicyDocInput): Promise<PolicyDoc> { return this.service.update(id, dto); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Delete(':id') remove(@Param('id') id: string): Promise<void> { return this.service.remove(id); } }

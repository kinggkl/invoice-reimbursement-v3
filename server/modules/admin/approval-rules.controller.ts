import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { APP_ROLES, type ApprovalRule, type ApprovalRuleListResponse } from '@shared/api.interface';
import { ApprovalRulesService } from './approval-rules.service';
import { CreateApprovalRuleInput, ReorderApprovalRulesInput, UpdateApprovalRuleInput } from './dto/approval-rule.dto';
@Controller('api/admin/approval-rules')
export class ApprovalRulesController { constructor(private readonly service: ApprovalRulesService) {} @CanRole([APP_ROLES.admin]) @Get() list(): Promise<ApprovalRuleListResponse> { return this.service.list(); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Post() create(@Body() dto: CreateApprovalRuleInput): Promise<ApprovalRule> { return this.service.create(dto); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateApprovalRuleInput): Promise<ApprovalRule> { return this.service.update(id, dto); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Post('reorder') reorder(@Body() dto: ReorderApprovalRulesInput): Promise<ApprovalRuleListResponse> { return this.service.reorder(dto.orderedIds); } }

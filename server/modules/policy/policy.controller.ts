import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { ALL_APP_ROLES, type PolicyAskResponse, type PolicyDocListResponse } from '@shared/api.interface';
import { PolicyService } from './policy.service';
import { PolicyAskInput, PolicyDocsQuery } from './dto/policy-ask.dto';
@Controller('api/policy')
export class PolicyController { constructor(private readonly service: PolicyService) {} @CanRole(ALL_APP_ROLES) @Get('docs') docs(@Query() query: PolicyDocsQuery): Promise<PolicyDocListResponse> { return this.service.list(query.page === undefined ? 1 : Number(query.page), query.pageSize === undefined ? 20 : Number(query.pageSize)); } @NeedLogin() @CanRole(ALL_APP_ROLES) @Post('ask') ask(@Body() dto: PolicyAskInput): Promise<PolicyAskResponse> { return this.service.ask(dto.question); } }

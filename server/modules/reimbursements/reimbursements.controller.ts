import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import {
  ALL_APP_ROLES,
  APP_ROLES,
  type ApprovalActionDto as ApprovalActionContract,
  type PreviewChainDto as PreviewChainContract,
  type PreviewChainResponse,
  type ReimbursementDetail,
  type ReimbursementListQuery,
  type ReimbursementListResponse,
  type SmartSubmitDto as SmartSubmitContract,
} from '@shared/api.interface';
import type { Request } from 'express';

import { ApprovalActionDto } from './dto/approval-action.dto';
import { PreviewChainDto } from './dto/preview-chain.dto';
import { ReimbursementListQueryDto } from './dto/reimbursement-list-query.dto';
import { SmartSubmitDto } from './dto/smart-submit.dto';
import { ReimbursementsService } from './reimbursements.service';

interface AuthenticatedRequest extends Request {
  userContext: Request['userContext'] & {
    userId: string;
    roles?: string[];
  };
}

@Controller('api/reimbursements')
export class ReimbursementsController {
  constructor(private readonly reimbursementsService: ReimbursementsService) {}

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Post('preview-chain')
  async previewChain(
    @Body() dto: PreviewChainDto,
  ): Promise<PreviewChainResponse> {
    const input: PreviewChainContract = dto;
    return this.reimbursementsService.previewChain(input);
  }

  @CanRole(ALL_APP_ROLES)
  @Get()
  async list(
    @Req() req: AuthenticatedRequest,
    @Query() query: ReimbursementListQueryDto,
  ): Promise<ReimbursementListResponse> {
    const input: ReimbursementListQuery = query;
    return this.reimbursementsService.list(input, {
      userId: req.userContext.userId,
      roles: req.userContext.roles ?? [],
    });
  }

  @CanRole(ALL_APP_ROLES)
  @Get(':id')
  async getById(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<ReimbursementDetail> {
    return this.reimbursementsService.getDetail(id, {
      userId: req.userContext.userId,
      roles: req.userContext.roles ?? [],
    });
  }

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Post('smart-submit')
  async smartSubmit(
    @Req() req: AuthenticatedRequest,
    @Body() dto: SmartSubmitDto,
  ): Promise<ReimbursementDetail> {
    const input: SmartSubmitContract = dto;
    return this.reimbursementsService.smartSubmit(
      input,
      req.userContext.userId,
    );
  }

  @CanRole([APP_ROLES.approver])
  @NeedLogin()
  @Post(':id/approve')
  async approve(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ApprovalActionDto,
  ): Promise<ReimbursementDetail> {
    const input: ApprovalActionContract = dto;
    return this.reimbursementsService.approve(
      id,
      input,
      req.userContext.userId,
    );
  }

  @CanRole([APP_ROLES.approver])
  @NeedLogin()
  @Post(':id/reject')
  async reject(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ApprovalActionDto,
  ): Promise<ReimbursementDetail> {
    const input: ApprovalActionContract = dto;
    return this.reimbursementsService.reject(id, input, req.userContext.userId);
  }

  @CanRole(ALL_APP_ROLES)
  @NeedLogin()
  @Post(':id/withdraw')
  async withdraw(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ): Promise<ReimbursementDetail> {
    return this.reimbursementsService.withdraw(id, req.userContext.userId);
  }
}

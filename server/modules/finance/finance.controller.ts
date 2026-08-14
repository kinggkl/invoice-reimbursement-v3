import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import {
  APP_ROLES,
  type FinanceQueueCountsResponse,
  type FinanceQueueQuery,
  type ReimbursementDetail,
  type ReimbursementListResponse,
} from '@shared/api.interface';
import type { Request } from 'express';

import {
  FinanceMarkPaidDto,
  FinanceReturnDto,
  FinanceReviewPassDto,
} from './dto/finance-action.dto';
import { FinanceQueueQueryDto } from './dto/finance-queue-query.dto';
import { FinanceService } from './finance.service';

interface AuthenticatedRequest extends Request {
  userContext: Request['userContext'] & { userId: string };
}

@Controller('api/finance')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @CanRole([APP_ROLES.finance, APP_ROLES.admin])
  @Get('queue')
  async queue(
    @Query() query: FinanceQueueQueryDto,
  ): Promise<ReimbursementListResponse> {
    const input: FinanceQueueQuery = query;
    return this.financeService.queue(input);
  }

  @CanRole([APP_ROLES.finance, APP_ROLES.admin])
  @Get('counts')
  async counts(): Promise<FinanceQueueCountsResponse> {
    return this.financeService.counts();
  }

  @CanRole([APP_ROLES.finance, APP_ROLES.admin])
  @NeedLogin()
  @Post(':id/review-pass')
  async reviewPass(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: FinanceReviewPassDto,
  ): Promise<ReimbursementDetail> {
    return this.financeService.reviewPass(id, dto, req.userContext.userId);
  }

  @CanRole([APP_ROLES.finance, APP_ROLES.admin])
  @NeedLogin()
  @Post(':id/return')
  async returnToSubmitter(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: FinanceReturnDto,
  ): Promise<ReimbursementDetail> {
    return this.financeService.returnToSubmitter(
      id,
      dto,
      req.userContext.userId,
    );
  }

  @CanRole([APP_ROLES.finance, APP_ROLES.admin])
  @NeedLogin()
  @Post(':id/mark-paid')
  async markPaid(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: FinanceMarkPaidDto,
  ): Promise<ReimbursementDetail> {
    return this.financeService.markPaid(id, dto, req.userContext.userId);
  }
}

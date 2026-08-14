import { Controller, Get, Req } from '@nestjs/common';
import { CanRole } from '@lark-apaas/fullstack-nestjs-core';
import {
  ALL_APP_ROLES,
  type AnomalyListResponse,
  type DashboardStatsResponse,
  type NavCountsResponse,
} from '@shared/api.interface';
import type { Request } from 'express';

import { DashboardService } from './dashboard.service';

interface AuthenticatedRequest extends Request {
  userContext: Request['userContext'] & { userId: string; roles?: string[] };
}

@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @CanRole(ALL_APP_ROLES)
  @Get('stats')
  async stats(
    @Req() req: AuthenticatedRequest,
  ): Promise<DashboardStatsResponse> {
    return this.dashboardService.stats(
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }

  @CanRole(ALL_APP_ROLES)
  @Get('anomalies')
  async anomalies(
    @Req() req: AuthenticatedRequest,
  ): Promise<AnomalyListResponse> {
    return this.dashboardService.anomalies(
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }

  @CanRole(ALL_APP_ROLES)
  @Get('nav-counts')
  async navCounts(
    @Req() req: AuthenticatedRequest,
  ): Promise<NavCountsResponse> {
    return this.dashboardService.navCounts(
      req.userContext.userId,
      req.userContext.roles ?? [],
    );
  }
}

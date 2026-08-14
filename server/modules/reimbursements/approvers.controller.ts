import { Controller, Get } from '@nestjs/common';
import { CanRole } from '@lark-apaas/fullstack-nestjs-core';
import {
  ALL_APP_ROLES,
  type ApproverListResponse,
} from '@shared/api.interface';

import { ApproversService } from './approvers.service';

@Controller('api/reimbursements')
export class ApproversController {
  constructor(private readonly approversService: ApproversService) {}

  @CanRole(ALL_APP_ROLES)
  @Get('approvers')
  async list(): Promise<ApproverListResponse> {
    return this.approversService.list();
  }
}

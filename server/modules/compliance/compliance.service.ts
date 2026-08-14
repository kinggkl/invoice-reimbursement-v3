import { Injectable } from '@nestjs/common';
import type { PrecheckResult } from '@shared/api.interface';

import { ComplianceJudgeClient } from './compliance-judge.client';
import {
  CrossCheckService,
  type CrossCheckResult,
  type PrecheckParams,
} from './cross-check.service';

@Injectable()
export class ComplianceService {
  constructor(
    private readonly crossCheckService: CrossCheckService,
    private readonly complianceJudgeClient: ComplianceJudgeClient,
  ) {}

  async runPrecheck(params: PrecheckParams): Promise<PrecheckResult> {
    const crossCheck: CrossCheckResult =
      await this.crossCheckService.check(params);
    return this.complianceJudgeClient.run(params, crossCheck);
  }
}

import { Module } from '@nestjs/common';

import { ComplianceJudgeClient } from './compliance-judge.client';
import { ComplianceService } from './compliance.service';
import { CrossCheckService } from './cross-check.service';

@Module({
  providers: [ComplianceService, CrossCheckService, ComplianceJudgeClient],
  exports: [ComplianceService],
})
export class ComplianceModule {}

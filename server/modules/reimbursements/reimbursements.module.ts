import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';

import { ComplianceModule } from '../compliance/compliance.module';
import { ApproversController } from './approvers.controller';
import { ApproversService } from './approvers.service';
import { ReimbursementsController } from './reimbursements.controller';
import { ReimbursementsService } from './reimbursements.service';
import { RuleEngineService } from './rule-engine.service';

@Module({
  imports: [ComplianceModule, NotificationsModule],
  controllers: [ApproversController, ReimbursementsController],
  providers: [ReimbursementsService, RuleEngineService, ApproversService],
})
export class ReimbursementsModule {}

import { APP_FILTER } from '@nestjs/core';
import { Module } from '@nestjs/common';
import { PlatformModule } from '@lark-apaas/fullstack-nestjs-core';

import { GlobalExceptionFilter } from './common/filters/exception.filter';
import { ViewModule } from './modules/view/view.module';

import { InvoicesModule } from './modules/invoices/invoices.module';
import { ReimbursementsModule } from './modules/reimbursements/reimbursements.module';
import { FinanceModule } from './modules/finance/finance.module';
import { PolicyModule } from './modules/policy/policy.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { AdminModule } from './modules/admin/admin.module';
import { ComplianceModule } from './modules/compliance/compliance.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AiProviderModule } from './modules/ai-provider/ai-provider.module';

@Module({
  imports: [
    // 平台 Module，提供平台能力
    PlatformModule.forRoot(),
    // ====== @route-section: business-modules START ======
    // Place all business modules here.Do NOT add fallback modules here.
    InvoicesModule,
    ReimbursementsModule,
    FinanceModule,
    PolicyModule,
    DashboardModule,
    AdminModule,
    ComplianceModule,
    NotificationsModule,
    AiProviderModule,
    // ====== @route-section: business-modules END ======

    // ⚠️ @route-order: last
    // ViewModule is the fallback route module, must be registered last.
    ViewModule,
  ],
  providers: [
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}

import { Module } from '@nestjs/common';
import { ApprovalRulesController } from './approval-rules.controller';
import { ApprovalRulesService } from './approval-rules.service';
import { ComplianceRulesController } from './compliance-rules.controller';
import { ComplianceRulesService } from './compliance-rules.service';
import { DepartmentConfigsController } from './department-configs.controller';
import { DepartmentConfigsService } from './department-configs.service';
import { PolicyDocsController } from './policy-docs.controller';
import { PolicyDocsService } from './policy-docs.service';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
@Module({ controllers: [ApprovalRulesController, DepartmentConfigsController, ComplianceRulesController, PolicyDocsController, SettingsController], providers: [ApprovalRulesService, DepartmentConfigsService, ComplianceRulesService, PolicyDocsService, SettingsService] })
export class AdminModule {}

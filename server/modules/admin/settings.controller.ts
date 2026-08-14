import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CanRole, NeedLogin } from '@lark-apaas/fullstack-nestjs-core';
import { APP_ROLES, type AppSettings } from '@shared/api.interface';
import { SettingsService } from './settings.service';
import { UpdateAppSettingsInput } from './dto/settings.dto';
@Controller('api/admin/settings')
export class SettingsController { constructor(private readonly service: SettingsService) {} @CanRole([APP_ROLES.admin]) @Get() get(): Promise<AppSettings> { return this.service.get(); } @NeedLogin() @CanRole([APP_ROLES.admin]) @Patch() update(@Body() dto: UpdateAppSettingsInput): Promise<AppSettings> { return this.service.update(dto); } }

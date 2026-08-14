import { Inject, Injectable } from '@nestjs/common';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { eq } from 'drizzle-orm';
import { appConfig } from '@server/database/schema';
import { type AppSettings, type UpdateAppSettingsDto } from '@shared/api.interface';
const DEFAULTS: AppSettings = { notifyWebhookUrl: '', notifyWebhookSecret: '', appBaseUrl: '', largeAmountThreshold: 10000, reminderDays: 3 };
const KEYS: Record<keyof UpdateAppSettingsDto, string> = { notifyWebhookUrl: 'notify_webhook_url', notifyWebhookSecret: 'notify_webhook_secret', appBaseUrl: 'app_base_url', largeAmountThreshold: 'large_amount_threshold', reminderDays: 'reminder_days' };
@Injectable()
export class SettingsService {
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase) {}
  async get(): Promise<AppSettings> { const rows = await this.db.select().from(appConfig); const values: Record<string, string> = {}; for (const row of rows) values[row.configKey] = row.configValue; return { notifyWebhookUrl: values.notify_webhook_url ?? DEFAULTS.notifyWebhookUrl, notifyWebhookSecret: values.notify_webhook_secret ? '***' : '', appBaseUrl: values.app_base_url ?? DEFAULTS.appBaseUrl, largeAmountThreshold: values.large_amount_threshold === undefined ? DEFAULTS.largeAmountThreshold : Number(values.large_amount_threshold), reminderDays: values.reminder_days === undefined ? DEFAULTS.reminderDays : Number(values.reminder_days) }; }
  async update(dto: UpdateAppSettingsDto): Promise<AppSettings> { for (const key of Object.keys(KEYS) as Array<keyof UpdateAppSettingsDto>) { const value = dto[key]; if (value === undefined || (key === 'notifyWebhookSecret' && value === '***')) continue; const stringValue = String(value); const existing = await this.db.select({ id: appConfig.id }).from(appConfig).where(eq(appConfig.configKey, KEYS[key])).limit(1); if (existing[0] === undefined) await this.db.insert(appConfig).values({ configKey: KEYS[key], configValue: stringValue }); else await this.db.update(appConfig).set({ configValue: stringValue }).where(eq(appConfig.configKey, KEYS[key])); } return this.get(); }
}

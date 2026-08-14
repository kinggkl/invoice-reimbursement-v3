import { Injectable, Inject, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { DRIZZLE_DATABASE, type PostgresJsDatabase } from '@lark-apaas/fullstack-nestjs-core';
import { createHmac } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { appConfig } from '@server/database/schema';
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  constructor(@Inject(DRIZZLE_DATABASE) private readonly db: PostgresJsDatabase, private readonly http: HttpService) {}
  async notify(title: string, content: string): Promise<void> { const rows = await this.db.select().from(appConfig).where(eq(appConfig.configKey, 'notify_webhook_url')).limit(1); const url = rows[0]?.configValue ?? ''; if (!url) return; const secretRows = await this.db.select().from(appConfig).where(eq(appConfig.configKey, 'notify_webhook_secret')).limit(1); const secret = secretRows[0]?.configValue ?? ''; const body: Record<string, unknown> = { msg_type: 'text', content: { text: `${title}\n${content}` } }; if (secret) { const timestamp = Math.floor(Date.now() / 1000).toString(); body.timestamp = timestamp; body.sign = createHmac('sha256', secret).update(`${timestamp}\n${secret}`).digest('base64'); } try { await this.http.axiosRef.post(url, body); } catch (error) { this.logger.warn(`飞书群机器人通知失败：${error instanceof Error ? error.stack ?? error.message : String(error)}`); } }
}

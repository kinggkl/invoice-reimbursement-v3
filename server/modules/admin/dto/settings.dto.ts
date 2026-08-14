import type { UpdateAppSettingsDto } from '@shared/api.interface';
export class UpdateAppSettingsInput implements UpdateAppSettingsDto { notifyWebhookUrl?: string; notifyWebhookSecret?: string; appBaseUrl?: string; largeAmountThreshold?: number; reminderDays?: number; }

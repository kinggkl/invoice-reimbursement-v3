import type { CreatePolicyDocDto, UpdatePolicyDocDto } from '@shared/api.interface';
export class CreatePolicyDocInput implements CreatePolicyDocDto { title!: string; content!: string; sourceUrl?: string; category?: string; isActive?: boolean; }
export class UpdatePolicyDocInput implements UpdatePolicyDocDto { title?: string; content?: string; sourceUrl?: string | null; category?: string | null; isActive?: boolean; }

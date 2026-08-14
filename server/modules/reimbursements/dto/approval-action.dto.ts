import { IsOptional, IsString, MaxLength } from 'class-validator';

import type { ApprovalActionDto as ApprovalActionContract } from '@shared/api.interface';

export class ApprovalActionDto implements ApprovalActionContract {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

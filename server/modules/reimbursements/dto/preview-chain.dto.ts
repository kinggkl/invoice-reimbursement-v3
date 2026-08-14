import { Type } from 'class-transformer';
import { IsNumber, IsObject, IsString, Min, IsNotEmpty } from 'class-validator';

import type { PreviewChainDto as PreviewChainContract } from '@shared/api.interface';

export class PreviewChainDto implements PreviewChainContract {
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  totalAmount!: number;

  @IsObject()
  categoryAmounts!: PreviewChainContract['categoryAmounts'];

  @IsString()
  @IsNotEmpty()
  departmentId!: string;
}

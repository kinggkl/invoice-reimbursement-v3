import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

import type {
  FinanceMarkPaidDto as FinanceMarkPaidContract,
  FinanceReturnDto as FinanceReturnContract,
  FinanceReviewPassDto as FinanceReviewPassContract,
} from '@shared/api.interface';

export class FinanceReviewPassDto implements FinanceReviewPassContract {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class FinanceReturnDto implements FinanceReturnContract {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  comment!: string;
}

export class FinanceMarkPaidDto implements FinanceMarkPaidContract {
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  paymentMethod!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  paymentRef?: string;
}

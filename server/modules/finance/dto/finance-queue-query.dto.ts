import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Min } from 'class-validator';

import {
  PRECHECK_CONCLUSIONS,
  RISK_LEVELS,
  type FinanceQueueQuery as FinanceQueueQueryContract,
  type PrecheckConclusion,
  type ReimbursementStatus,
  type RiskLevel,
} from '@shared/api.interface';

export class FinanceQueueQueryDto implements FinanceQueueQueryContract {
  @IsIn(['approved', 'processing', 'paid', 'finance_returned'])
  @Type(() => String)
  status!: Extract<
    ReimbursementStatus,
    'approved' | 'processing' | 'paid' | 'finance_returned'
  >;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pageSize?: number;

  @IsOptional()
  @IsIn([...PRECHECK_CONCLUSIONS])
  @Type(() => String)
  precheckConclusion?: PrecheckConclusion;

  @IsOptional()
  @IsIn([...RISK_LEVELS])
  @Type(() => String)
  precheckRiskLevel?: RiskLevel;

  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  sortByRisk?: boolean;
}

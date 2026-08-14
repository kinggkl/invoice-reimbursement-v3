import { Transform, Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, Min } from 'class-validator';

import {
  REIMBURSEMENT_STATUSES,
  type ReimbursementListQuery as ReimbursementListQueryContract,
  type ReimbursementStatus,
} from '@shared/api.interface';

const splitStatuses = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') {
    return value;
  }
  return value
    .split(',')
    .map((item: string): string => item.trim())
    .filter((item: string): boolean => item.length > 0);
};

export class ReimbursementListQueryDto implements ReimbursementListQueryContract {
  @IsIn(['mine', 'toApprove'])
  @Type(() => String)
  scope!: ReimbursementListQueryContract['scope'];

  @IsOptional()
  @IsIn([...REIMBURSEMENT_STATUSES])
  @Type(() => String)
  status?: ReimbursementStatus;

  @IsOptional()
  @Transform(splitStatuses)
  @Type(() => String)
  @IsArray()
  @IsIn([...REIMBURSEMENT_STATUSES], { each: true })
  statuses?: ReimbursementStatus[];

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
}

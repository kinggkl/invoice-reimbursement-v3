import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

import {
  INVOICE_CATEGORIES,
  type InvoiceCategory,
  type InvoiceListQuery,
} from '@shared/api.interface';

export class InvoiceListQueryDto implements InvoiceListQuery {
  @IsOptional()
  @IsIn(['unused', 'used'])
  @Type(() => String)
  usage?: InvoiceListQuery['usage'];

  @IsOptional()
  @IsIn([...INVOICE_CATEGORIES])
  @Type(() => String)
  category?: InvoiceCategory;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;
}

import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsNotEmpty,
} from 'class-validator';

import {
  INVOICE_CATEGORIES,
  type InvoiceCategory,
  type UpdateInvoiceDto as UpdateInvoiceContract,
} from '@shared/api.interface';

export class UpdateInvoiceDto implements UpdateInvoiceContract {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  invoiceCode?: string;

  @IsOptional()
  @IsDateString()
  invoiceDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  amount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  taxAmount?: number;

  @IsOptional()
  @IsString()
  sellerName?: string;

  @IsOptional()
  @IsString()
  buyerName?: string;

  @IsOptional()
  @IsIn([...INVOICE_CATEGORIES])
  @Type(() => String)
  category?: InvoiceCategory;
}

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
  INVOICE_FILE_TYPES,
  type CreateInvoiceDto as CreateInvoiceContract,
  type InvoiceCategory,
  type InvoiceFileType,
} from '@shared/api.interface';

export class CreateInvoiceDto implements CreateInvoiceContract {
  @IsString()
  @IsNotEmpty()
  invoiceNumber!: string;

  @IsOptional()
  @IsString()
  invoiceCode?: string;

  @IsOptional()
  @IsDateString()
  invoiceDate?: string;

  @Type(() => Number)
  @IsNumber()
  amount!: number;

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

  @IsIn([...INVOICE_CATEGORIES])
  @Type(() => String)
  category!: InvoiceCategory;

  @IsString()
  @IsNotEmpty()
  fileUrl!: string;

  @IsIn([...INVOICE_FILE_TYPES])
  @Type(() => String)
  fileType!: InvoiceFileType;

  @IsOptional()
  @IsString()
  ocrRawText?: string;
}

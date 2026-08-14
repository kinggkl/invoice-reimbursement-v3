import { Type } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

import {
  INVOICE_FILE_TYPES,
  type InvoiceFileType,
  type InvoiceOcrRequestDto as InvoiceOcrRequestContract,
} from '@shared/api.interface';

export class InvoiceOcrRequestDto implements InvoiceOcrRequestContract {
  @IsString()
  @IsNotEmpty()
  fileUrl!: string;

  @IsIn([...INVOICE_FILE_TYPES])
  @Type(() => String)
  fileType!: InvoiceFileType;
}

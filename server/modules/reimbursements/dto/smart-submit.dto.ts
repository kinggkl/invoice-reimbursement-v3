import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

import type { SmartSubmitDto as SmartSubmitContract } from '@shared/api.interface';

export class SmartSubmitDto implements SmartSubmitContract {
  @IsString()
  @IsNotEmpty()
  title!: string;

  @IsOptional()
  @IsString()
  reason?: string;

  @IsArray()
  @ArrayNotEmpty()
  @IsUUID('4', { each: true })
  @Type(() => String)
  existingInvoiceIds!: string[];

  @IsString()
  @IsNotEmpty()
  departmentId!: string;

  @IsString()
  @IsNotEmpty()
  departmentName!: string;

  @IsOptional()
  @IsUUID('4')
  @Type(() => String)
  resubmittedFromId?: string;
}

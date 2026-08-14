import { IsString, MaxLength } from 'class-validator';
import type { PolicyAskDto } from '@shared/api.interface';
export class PolicyAskInput implements PolicyAskDto {
  @IsString()
  @MaxLength(500)
  question!: string;
}
export class PolicyDocsQuery { page?: string; pageSize?: string; }

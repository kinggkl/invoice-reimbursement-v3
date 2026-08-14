import { IsNotEmpty, IsString } from 'class-validator';

export class CheckDuplicateQueryDto {
  @IsString()
  @IsNotEmpty()
  keyword!: string;
}

import { LegalDocumentKind } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { cleanText } from '../../../common/validation/clean-text';
import { IsDay } from '../clinics/clinics.dto';

const Trimmed = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? cleanText(value.replace(/\r\n?/g, '\n'))
      : value,
  );

export class ChangeItemDto {
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  text: string;
}

export class SaveVersionDto {
  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  changeSummary: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => ChangeItemDto)
  changeItems: ChangeItemDto[];

  @Trimmed()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100_000)
  body: string;

  @IsBoolean()
  isProvisional: boolean;

  @IsDay()
  effectiveOn: string;
}

export class DocumentKindDto {
  @IsEnum(LegalDocumentKind)
  kind: LegalDocumentKind;
}

import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PeriodDto } from '../clinic-settings/clinic-settings.dto';
import { Color, MAX_STEPS, StepDto, Text } from '../services/services.dto';

const oneLine = (text: string) => text.replace(/\s+/g, ' ');

/** Um texto numa linha, que pode ficar vazio. */
const Optional = (max: number) =>
  applyDecorators(
    Text((text) => oneLine(text) || null),
    IsOptional(),
    IsString(),
    MaxLength(max),
  );

/** Pode não vir, mas não pode ser apagado. */
const Kept = () => ValidateIf((_, value) => value !== undefined);

const ServiceIds = () =>
  applyDecorators(
    Kept(),
    IsArray(),
    ArrayMaxSize(1000),
    IsUUID(undefined, { each: true }),
  );

/** Um dia da grade. A tela oferece 2 períodos, e um corte pode deixar 3. */
export class ScheduleDayDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => PeriodDto)
  periods: PeriodDto[];
}

/** O que a própria pessoa muda. O que não vem fica como está. */
export class UpdateMyProfessionalDto {
  @Text(oneLine)
  @Kept()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  displayName?: string;

  @Optional(80)
  specialty?: string | null;

  @Optional(40)
  council?: string | null;

  /** Só os dias que mudaram. */
  @Kept()
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => ScheduleDayDto)
  week?: ScheduleDayDto[];
}

/** O que os donos mudam. */
export class UpdateProfessionalDto extends UpdateMyProfessionalDto {
  @Color()
  @Kept()
  color?: string;

  @Kept()
  @IsBoolean()
  showOnline?: boolean;

  @ServiceIds()
  addServiceIds?: string[];

  @ServiceIds()
  removeServiceIds?: string[];
}

export class CheckProtocolDto {
  /** A data do protocolo da clínica que a tela mostrava. */
  @IsISO8601()
  seenAt: string;
}

export class OwnProtocolDto extends CheckProtocolDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'A versão precisa de pelo menos um passo.' })
  @ArrayMaxSize(MAX_STEPS)
  @ValidateNested({ each: true })
  @Type(() => StepDto)
  steps: StepDto[];
}

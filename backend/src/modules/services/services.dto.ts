import { applyDecorators } from '@nestjs/common';
import { ConsultationKind, ServiceKind } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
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
import { cleanText } from '../../common/validation/clean-text';

/** As cores de um serviço na agenda. */
export const SERVICE_COLORS = [
  ...['#D6457A', '#1976D2', '#7C5CC4', '#2E9E5B', '#E07B1F', '#475467'],
];
export const MAX_STEPS = 50;

/** Um texto que o banco aceita, com o acento junto da letra. */
export const Text = (shape: (text: string) => string | null) =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? shape(cleanText(value).normalize('NFC'))
      : value,
  );

const Name = (max: number) =>
  applyDecorators(
    Text((text) => text.replace(/\s+/g, ' ')),
    IsString(),
    IsNotEmpty(),
    MaxLength(max),
  );

const Instructions = () =>
  applyDecorators(
    Text((text) => text || null),
    IsOptional(),
    IsString(),
    MaxLength(2000),
  );

/** Uma das cores, em maiúsculas. */
export const Color = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.toUpperCase() : value,
    ),
    IsIn(SERVICE_COLORS, { message: 'Escolha uma das cores.' }),
  );

const Between = (min: number, max: number) =>
  applyDecorators(IsInt(), Min(min), Max(max));

/** Sempre preenchido: na edição pode não vir, e na criação precisa vir. */
const Kept = () =>
  ValidateIf(
    (dto, value) => value !== undefined || dto instanceof CreateServiceDto,
  );

/** Quem realiza o serviço, com os valores próprios. `null`: o padrão. */
export class PerformerDto {
  /** O do perfil profissional. */
  @IsUUID()
  id: string;

  @IsBoolean()
  performs: boolean;

  @IsOptional()
  @Between(0, 9_999_999)
  priceCents?: number | null;

  @IsOptional()
  @Between(5, 720)
  durationMinutes?: number | null;
}

/** Só o que a pessoa mudou: o que não vem fica como está. */
export class UpdateServiceDto {
  @Kept()
  @Name(120)
  name?: string;

  @Kept()
  @IsUUID()
  categoryId?: string;

  @Kept()
  @IsEnum(ServiceKind)
  kind?: ServiceKind;

  @IsOptional()
  @IsEnum(ConsultationKind)
  consultationKind?: ConsultationKind | null;

  @Kept()
  @Between(5, 720)
  durationMinutes?: number;

  @Kept()
  @Between(0, 9_999_999)
  priceCents?: number;

  @Color()
  @Kept()
  color?: string;

  @Kept()
  @Between(0, 240)
  prepMinutes?: number;

  /** Se a espera cabe no atendimento, o serviço confere. */
  @IsOptional()
  @Between(1, 720)
  waitStartMinutes?: number | null;

  @IsOptional()
  @Between(1, 720)
  waitDurationMinutes?: number | null;

  @Kept()
  @IsBoolean()
  showOnline?: boolean;

  @Kept()
  @IsBoolean()
  showPriceOnline?: boolean;

  @IsOptional()
  @Between(1, 730)
  returnAfterDays?: number | null;

  @IsOptional()
  @Between(1, 100)
  suggestedSessions?: number | null;

  @Instructions()
  preInstructions?: string | null;

  @Instructions()
  postInstructions?: string | null;

  @Kept()
  @IsBoolean()
  isActive?: boolean;

  /** Só quem mudou. O serviço pode ficar sem ninguém. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @ValidateNested({ each: true })
  @Type(() => PerformerDto)
  professionals?: PerformerDto[] | null;
}

export class NewStepDto {
  @Text((text) => text.replaceAll('\r\n', '\n'))
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  text: string;
}

export class StepDto extends NewStepDto {
  /** O id do passo que já existia. Um id de fora vira um passo novo. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  id?: string | null;
}

export class CreateServiceDto extends UpdateServiceDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_STEPS)
  @ValidateNested({ each: true })
  @Type(() => NewStepDto)
  protocolSteps?: NewStepDto[] | null;
}

export class UpdateProtocolDto {
  @IsArray()
  @ArrayMaxSize(MAX_STEPS)
  @ValidateNested({ each: true })
  @Type(() => StepDto)
  steps: StepDto[];
}

export class CategoryNameDto {
  @IsUUID()
  id: string;

  @Name(40)
  name: string;
}

export class RenameCategoriesDto {
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => CategoryNameDto)
  categories: CategoryNameDto[];
}

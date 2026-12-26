import { applyDecorators } from '@nestjs/common';
import {
  ClinicDocumentType,
  ClinicType,
  LocalHolidayScope,
} from '@prisma/client';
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
  Matches,
  Max,
  MaxLength,
  Min,
  Validate,
  ValidateIf,
  ValidateNested,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
} from 'class-validator';
import { cleanText } from '../../common/validation/clean-text';
import { OneLine } from '../auth/auth.dto';
import { SLUG_MESSAGE, SLUG_PATTERN } from './slug-rules';

/** Os fusos que a tela oferece. */
export const CLINIC_TIME_ZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Cuiaba',
  'America/Rio_Branco',
  'America/Noronha',
] as const;

export const STATES = [
  ...['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS'],
  ...['MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC'],
  ...['SP', 'SE', 'TO'],
];

/** Tira a máscara, e só ela: uma letra no lugar errado é recusada. */
const Unmasked = (mask: RegExp) =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string'
      ? value.replace(mask, '').toUpperCase() || null
      : value,
  );
const EmptyAsNull = () =>
  Transform(({ value }: { value: unknown }) => (value === '' ? null : value));

/** Um texto que pode ficar vazio. */
const FreeText = (max: number) =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string'
        ? cleanText(value).replace(/\s+/g, ' ') || null
        : value,
    ),
    IsOptional(),
    IsString(),
    MaxLength(max),
  );

const INSTAGRAM_MESSAGE =
  'Digite o nome de usuário do Instagram, como @clinicamodelo.';
const instagramUser = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/^@/, '') || null;

/** Pode não vir, mas não pode ser apagado. */
const Kept = () => ValidateIf((_, value) => value !== undefined);

/** Só o que a pessoa mudou: o que não vem fica como está. */
export class UpdateClinicProfileDto {
  @OneLine()
  @Kept()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @EmptyAsNull()
  @IsOptional()
  @IsEnum(ClinicType)
  type?: ClinicType | null;

  /** Sempre com o `document`. */
  @EmptyAsNull()
  @IsOptional()
  @IsEnum(ClinicDocumentType)
  documentType?: ClinicDocumentType | null;

  /** Os dígitos são conferidos no serviço, que sabe o tipo. */
  @Unmasked(/[\s./-]/g)
  @IsOptional()
  @IsString()
  @MaxLength(14)
  document?: string | null;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @Kept()
  @Matches(/^#[0-9A-F]{6}$/, { message: 'Cor inválida.' })
  brandColor?: string;

  @Unmasked(/[\s()-]/g)
  @IsOptional()
  @Matches(/^[1-9][1-9]\d{8,9}$/, {
    message: 'Digite um telefone válido, com o DDD.',
  })
  phone?: string | null;

  @Unmasked(/[\s.-]/g)
  @IsOptional()
  @Matches(/^\d{8}$/, { message: 'O CEP tem 8 números.' })
  postalCode?: string | null;

  @FreeText(160)
  street?: string | null;

  @FreeText(20)
  number?: string | null;

  @FreeText(80)
  complement?: string | null;

  @FreeText(100)
  district?: string | null;

  @FreeText(100)
  city?: string | null;

  @Unmasked(/\s/g)
  @IsOptional()
  @IsIn(STATES, { message: 'Escolha o estado.' })
  state?: string | null;

  /** Com ou sem o `@`, ou o endereço inteiro do perfil. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? instagramUser(value) : value,
  )
  @IsOptional()
  @Matches(/^[a-z0-9._]{1,30}$/, { message: INSTAGRAM_MESSAGE })
  instagram?: string | null;

  @Kept()
  @IsIn(CLINIC_TIME_ZONES)
  timezone?: string;

  /** O de hoje pode passar de 40. O serviço confere o tamanho do novo. */
  @Kept()
  @IsString()
  @MaxLength(80)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug?: string;
}

export class SlugCheckDto {
  @IsString()
  @MaxLength(80)
  @Matches(SLUG_PATTERN, { message: SLUG_MESSAGE })
  slug: string;
}

export class PostalCodeDto {
  @Matches(/^\d{8}$/, { message: 'O CEP tem 8 números.' })
  cep: string;
}

export class UpdateParametersDto {
  @IsInt()
  @Min(5)
  @Max(60)
  arrivalAlertMinutes: number;
}

/** Uma data do calendário que existe, `aaaa-mm-dd`. */
@ValidatorConstraint({ name: 'calendarDay' })
export class CalendarDay implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  }
  defaultMessage(): string {
    return 'Data inválida.';
  }
}

const Time = () =>
  Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Hora inválida.' });

/** Uma lista que pode não vir, com um teto só para o pedido não crescer. */
const ListOf = (item: () => new () => object, max: number) =>
  applyDecorators(
    Kept(),
    IsArray(),
    ArrayMaxSize(max),
    ValidateNested({ each: true }),
    Type(item),
  );
const LIST_MAX = 100;

export class PeriodDto {
  @Time()
  opensAt: string;

  @Time()
  closesAt: string;
}

export class WeekdayDto {
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => PeriodDto)
  periods: PeriodDto[];
}

export class HolidayDecisionDto {
  @IsUUID()
  id: string;

  @IsBoolean()
  isClosed: boolean;
}

export class NewLocalHolidayDto {
  @Validate(CalendarDay)
  date: string;

  @OneLine()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsEnum(LocalHolidayScope)
  scope: LocalHolidayScope;
}

export class NewRecessDto {
  @Validate(CalendarDay)
  startDate: string;

  @Validate(CalendarDay)
  endDate: string;

  /** Vazio vira "Recesso". */
  @OneLine()
  @IsString()
  @MaxLength(80)
  name: string;
}

/** Só o que mudou. */
export class UpdateClinicHoursDto {
  @ListOf(() => WeekdayDto, 7)
  week?: WeekdayDto[];

  @ListOf(() => HolidayDecisionDto, LIST_MAX)
  nationalHolidays?: HolidayDecisionDto[];

  @ListOf(() => NewLocalHolidayDto, LIST_MAX)
  addLocalHolidays?: NewLocalHolidayDto[];

  @ListOf(() => NewRecessDto, LIST_MAX)
  addRecesses?: NewRecessDto[];

  @Kept()
  @IsArray()
  @ArrayMaxSize(LIST_MAX)
  @IsUUID(undefined, { each: true })
  removeClosureIds?: string[];
}

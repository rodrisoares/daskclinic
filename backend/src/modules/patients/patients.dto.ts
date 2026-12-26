import { applyDecorators } from '@nestjs/common';
import {
  GuardianRelationship,
  PatientCreation,
  PatientOrigin,
  PatientSex,
  PromotionsRequest,
} from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  Validate,
  ValidateBy,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { cleanText } from '../../common/validation/clean-text';
import { MOBILE } from '../auth/account/account.dto';
import { OneLine } from '../auth/auth.dto';
import { isDocument } from '../clinic-settings/clinic-document';
import { CalendarDay } from '../clinic-settings/clinic-settings.dto';
import {
  ALLERGIES,
  type Allergy,
  type Contraindication,
  CONTRAINDICATIONS,
  MAX_TAGS_PER_PATIENT,
} from './patient-options';

export const PHONE_MESSAGE = 'Celular com DDD, por exemplo (11) 90000-0000.';
export const BIRTH_DATE_MESSAGE = 'Data de nascimento inválida.';
export const FOR_MINORS = 'Obrigatório para menor de idade.';
const NAME_MAX = 120;

type Problem = (value: string) => string | null;

/** Um campo de texto com uma mensagem só, a do primeiro problema. */
const Checked = (problem: Problem) => {
  const of = (value: unknown) =>
    problem(typeof value === 'string' ? value : '');
  return ValidateBy({
    name: 'checked',
    validator: {
      validate: (value) => of(value) === null,
      defaultMessage: (args) => of(args?.value) as string,
    },
  });
};
const tooLong = (value: string, max: number) =>
  value.length > max ? `Máximo de ${max} caracteres.` : null;

/** Tira a máscara, e só ela: uma letra no lugar errado é recusada. */
const Unmasked = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/[\s()./-]/g, '') || null : value,
  );
const phoneProblem: Problem = (value) =>
  MOBILE.test(value) ? null : PHONE_MESSAGE;
const cpfProblem =
  (message: string): Problem =>
  (value) =>
    isDocument('CPF', value) ? null : message;
const required =
  (next: Problem): Problem =>
  (value) =>
    value ? next(value) : FOR_MINORS;

/** Um texto que pode ficar vazio. */
const FreeText = (max: number, shape = (text: string) => text) =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? shape(cleanText(value)) || null : value,
    ),
    IsOptional(),
    IsString(),
    MaxLength(max),
  );
const oneLine = (text: string) => text.replace(/\s+/g, ' ');

const ChoicesOf = (options: readonly string[]) =>
  applyDecorators(
    IsOptional(),
    IsArray(),
    ArrayMaxSize(options.length),
    IsIn(options, { each: true }),
  );

/** Quem responde por um menor de idade. */
export class GuardianDto {
  @OneLine()
  @Checked(required((value) => tooLong(value, NAME_MAX)))
  name: string;

  @Unmasked()
  @Checked(required(cpfProblem('CPF inválido.')))
  cpf: string;

  @Unmasked()
  @Checked(required(phoneProblem))
  phone: string;

  @IsEnum(GuardianRelationship, { message: 'Obrigatório.' })
  relationship: GuardianRelationship;

  /** Quando o responsável também é paciente. */
  @IsOptional()
  @IsUUID()
  patientId?: string | null;
}

/** Só o que a pessoa preencheu ou mudou. `null` esvazia. */
export class PatientFieldsDto {
  @OneLine()
  @ValidateIf(
    (dto, value) => value !== undefined || dto instanceof CreatePatientDto,
  )
  @Checked((value) =>
    value.includes(' ')
      ? tooLong(value, NAME_MAX)
      : 'Escreva nome e sobrenome.',
  )
  name?: string;

  @Unmasked()
  @IsOptional()
  @Checked(phoneProblem)
  phone?: string | null;

  @Unmasked()
  @IsOptional()
  @Checked(cpfProblem('CPF inválido. Confira os números.'))
  cpf?: string | null;

  /** Se já passou, o serviço confere: o dia de hoje é o da clínica. */
  @IsOptional()
  @Validate(CalendarDay, { message: BIRTH_DATE_MESSAGE })
  birthDate?: string | null;

  @IsOptional()
  @IsEnum(PatientSex)
  sex?: PatientSex | null;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() || null : value,
  )
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @Unmasked()
  @IsOptional()
  @Checked((value) => (/^\d{8}$/.test(value) ? null : 'O CEP tem 8 números.'))
  zipCode?: string | null;

  @FreeText(200, oneLine)
  address?: string | null;

  @IsOptional()
  @IsEnum(PatientOrigin)
  origin?: PatientOrigin | null;

  @IsOptional()
  @IsUUID()
  referredByPatientId?: string | null;

  @FreeText(NAME_MAX, oneLine)
  referredByName?: string | null;

  @ChoicesOf(ALLERGIES)
  allergies?: Allergy[] | null;

  @FreeText(300, oneLine)
  otherAllergies?: string | null;

  @ChoicesOf(CONTRAINDICATIONS)
  contraindications?: Contraindication[] | null;

  @FreeText(2000, (text) => text.replaceAll('\r\n', '\n'))
  notes?: string | null;

  /** A lista inteira. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TAGS_PER_PATIENT, {
    message: `No máximo ${MAX_TAGS_PER_PATIENT} etiquetas por paciente.`,
  })
  @IsUUID(undefined, { each: true })
  tagIds?: string[] | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  noPromotions?: boolean;

  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianDto)
  guardian?: GuardianDto | null;
}

export class CreatePatientDto extends PatientFieldsDto {
  @IsEnum(PatientCreation)
  mode: PatientCreation;
}

export class UpdatePatientDto extends PatientFieldsDto {
  /** A pessoa pediu para voltar a receber promoções. */
  @IsOptional()
  @IsBoolean()
  confirmedPromotions?: boolean;

  /** Como a pessoa pediu para não receber. Só vale com o `noPromotions`. */
  @IsOptional()
  @IsEnum(PromotionsRequest)
  promotionsVia?: PromotionsRequest | null;
}

export const SITUATIONS = ['ACTIVE', 'INACTIVE', 'ALL'] as const;
export type Situation = (typeof SITUATIONS)[number];
export const SORTS = [
  ...(['name', 'phone', 'cpf', 'age'] as const),
  ...(['origin', 'tags', 'createdAt', 'missing'] as const),
] as const;
export type Sort = (typeof SORTS)[number];
export const DIRECTIONS = ['asc', 'desc'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** Um filtro ligado ou desligado no endereço. */
const Flag = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
    IsOptional(),
    IsBoolean(),
  );
const SearchText = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? cleanText(value) : value,
    ),
    IsOptional(),
    IsString(),
    MaxLength(120),
  );

export class ListPatientsDto {
  @SearchText()
  search?: string;

  @IsOptional()
  @IsIn(SITUATIONS)
  situation: Situation = 'ACTIVE';

  @Flag()
  incomplete?: boolean;

  @Flag()
  birthdays?: boolean;

  @IsOptional()
  @IsEnum(PatientOrigin)
  origin?: PatientOrigin;

  @IsOptional()
  @IsUUID()
  tagId?: string;

  @Flag()
  noPromotions?: boolean;

  @IsOptional()
  @IsIn(SORTS)
  sort: Sort = 'name';

  @IsOptional()
  @IsIn(DIRECTIONS)
  direction: Direction = 'asc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;
}

export class SuggestPatientsDto {
  @SearchText()
  search?: string;

  @Flag()
  adultsOnly?: boolean;

  @IsOptional()
  @IsUUID()
  exceptId?: string;
}

/** Um número pela metade não é erro: só não acha ninguém. */
export class CheckPatientDto {
  @Unmasked()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @Unmasked()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  cpf?: string | null;

  @IsOptional()
  @IsUUID()
  exceptId?: string | null;
}

export class TagNameDto {
  @OneLine()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  name: string;
}

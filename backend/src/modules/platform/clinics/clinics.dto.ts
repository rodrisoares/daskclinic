import { applyDecorators } from '@nestjs/common';
import { BillingCycle, ClinicBlockKind, ClinicType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { cleanText } from '../../../common/validation/clean-text';
import { Email, OneLine } from '../../auth/auth.dto';
import { MAX_SIGNUP_SEATS } from '../../auth/signup/signup.dto';
import type { Situation } from '../../subscription/situation';
import { OwnPasswordDto } from '../../team/team.dto';
import { CLINIC_SORTS, type ClinicSort } from './clinic-summary';

const SITUATIONS = [
  'TRIAL',
  'ACTIVE',
  'PAST_DUE',
  'READ_ONLY',
  'CANCELED',
  'BLOCKED',
] as const satisfies readonly Situation[];

/** Como a identidade da pessoa foi confirmada, antes de mexer no acesso dela. */
export const IDENTITY_CHECKS = [
  'VIDEO_CALL',
  'PHONE_CALL',
  'OTHER_OWNER',
  'OTHER',
] as const;
export type IdentityCheck = (typeof IDENTITY_CHECKS)[number];

const Trimmed = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? cleanText(value) : value,
  );
const IsReason = () =>
  applyDecorators(Trimmed(), IsString(), IsNotEmpty(), MaxLength(500));
const IsPersonName = () =>
  applyDecorators(OneLine(), IsString(), IsNotEmpty(), MaxLength(120));
const IsAccountEmail = () =>
  applyDecorators(Email(), IsEmail(), MaxLength(254));
/** Um dia do calendário, no fuso de Brasília. */
export const IsDay = () =>
  Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Escolha uma data válida.' });

export class ListClinicsDto {
  @IsOptional()
  @IsIn(SITUATIONS)
  situation?: Situation;

  @IsOptional()
  @IsEnum(BillingCycle)
  cycle?: BillingCycle;

  @IsOptional()
  @IsString()
  @MaxLength(254)
  search?: string;

  @IsOptional()
  @IsIn(CLINIC_SORTS)
  sort: ClinicSort = 'action';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  dir: 'asc' | 'desc' = 'asc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit = 20;
}

export class CreateClinicDto {
  @IsPersonName()
  name: string;

  @IsEnum(ClinicType)
  type: ClinicType;

  @IsPersonName()
  holderName: string;

  @IsAccountEmail()
  holderEmail: string;

  @IsInt()
  @Min(1)
  @Max(MAX_SIGNUP_SEATS)
  seats: number;

  @IsEnum(BillingCycle)
  cycle: BillingCycle;
}

export class UpdateHolderInviteDto extends OwnPasswordDto {
  @IsPersonName()
  name: string;

  @IsAccountEmail()
  email: string;
}

export class BlockClinicDto extends OwnPasswordDto {
  @IsEnum(ClinicBlockKind)
  kind: ClinicBlockKind;

  @IsReason()
  reason: string;
}

export class UnblockClinicDto {
  @Trimmed()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ExtendTrialDto {
  @ValidateIf(({ until }: ExtendTrialDto) => until === undefined)
  @IsIn([3, 7, 14])
  days?: number;

  @IsOptional()
  @IsDay()
  until?: string;

  @IsReason()
  reason: string;
}

export class ChangeClinicSeatsDto {
  @IsInt()
  @Min(1)
  @Max(MAX_SIGNUP_SEATS)
  seats: number;

  /** Quantas a tela mostrava. */
  @IsInt()
  currentSeats: number;

  @IsReason()
  reason: string;
}

export class SupportAccessDto extends OwnPasswordDto {
  @IsIn(IDENTITY_CHECKS)
  identity: IdentityCheck;

  @IsReason()
  reason: string;
}

export class ChangeAccessEmailDto extends SupportAccessDto {
  @IsAccountEmail()
  newEmail: string;
}

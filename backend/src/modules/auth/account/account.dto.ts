import { applyDecorators } from '@nestjs/common';
import { ListView, PatientsView, Theme } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Email, MAX_TYPED, OneLine } from '../auth.dto';

/** Celular com DDD, só os números: 11 dígitos, com o 9 depois do DDD. */
export const MOBILE = /^[1-9][1-9]9\d{8}$/;
export const IsMobile = () =>
  applyDecorators(
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.replace(/\D/g, '') || null : value,
    ),
    IsOptional(),
    Matches(MOBILE, { message: 'Digite um celular válido, com o DDD.' }),
  );

/** Só o que a pessoa mudou: o que não vem fica como está. */
export class UpdateProfileDto {
  @OneLine()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  /** Com ou sem máscara. Vazio apaga o celular. */
  @IsMobile()
  phone?: string | null;
}

export class UpdatePreferencesDto {
  @IsOptional()
  @IsEnum(Theme)
  theme?: Theme;

  @IsOptional()
  @IsBoolean()
  sidebarCollapsed?: boolean;

  @IsOptional()
  @IsEnum(ListView)
  teamView?: ListView;

  @IsOptional()
  @IsEnum(ListView)
  clinicsView?: ListView;

  @IsOptional()
  @IsEnum(ListView)
  servicesView?: ListView;

  @IsOptional()
  @IsEnum(PatientsView)
  patientsView?: PatientsView;
}

export class StartEmailChangeDto {
  @Email()
  @IsEmail()
  @MaxLength(254)
  newEmail: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;
}

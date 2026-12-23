import { Theme } from '@prisma/client';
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
import { Email, MAX_TYPED } from '../auth.dto';

/** Celular com DDD, só os números: 11 dígitos, com o 9 depois do DDD. */
const MOBILE = /^[1-9][1-9]9\d{8}$/;

/** Só o que a pessoa mudou: o que não vem fica como está. */
export class UpdateProfileDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  /** Com ou sem máscara. Vazio apaga o celular. */
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\D/g, '') || null : value,
  )
  @IsOptional()
  @Matches(MOBILE, { message: 'Digite um celular válido, com o DDD.' })
  phone?: string | null;
}

export class UpdatePreferencesDto {
  @IsOptional()
  @IsEnum(Theme)
  theme?: Theme;

  @IsOptional()
  @IsBoolean()
  sidebarCollapsed?: boolean;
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

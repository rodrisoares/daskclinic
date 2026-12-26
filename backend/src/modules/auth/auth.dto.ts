import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { cleanText } from '../../common/validation/clean-text';
import { IsStrongPassword } from './strong-password';

export const Email = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
/** Um nome numa linha só, sem espaços sobrando. */
export const OneLine = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? cleanText(value).replace(/\s+/g, ' ') : value,
  );
/** Teto de uma senha digitada, para não mandar um texto enorme ao hash. */
export const MAX_TYPED = 200;

export class LoginDto {
  @Email()
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;

  /** "Manter conectado". */
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  captchaToken?: string;
}

export class CodeDto {
  /** Do aplicativo (6 números) ou de recuperação. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string;
}

export class VerifyLoginCodeDto extends CodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  ticket: string;
}

export class SelectClinicDto {
  @IsUUID()
  clinicId: string;
}

export class ReadSessionDto {
  /** A página acabou de abrir, e não é só uma conferência no meio do uso. */
  @IsOptional()
  @IsIn(['1'])
  opening?: '1';
}

export class ForgotPasswordDto {
  @Email()
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  token: string;
}

export class ResetPasswordDto extends ResetTokenDto {
  @IsStrongPassword()
  newPassword: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  currentPassword: string;

  @IsStrongPassword()
  newPassword: string;

  /** "Sair dos outros aparelhos". Sem dizer, sai. */
  @IsOptional()
  @IsBoolean()
  signOutOthers?: boolean;
}

/** Desligar o 2FA e trocar os códigos: a senha e um código. */
export class ConfirmTwoFactorDto extends CodeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;
}

export class StartTwoFactorDto {
  @IsOptional()
  @IsString()
  @MaxLength(MAX_TYPED)
  password?: string;
}

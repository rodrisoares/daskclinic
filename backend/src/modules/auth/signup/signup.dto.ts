import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Email, MAX_TYPED, ResetTokenDto } from '../auth.dto';
import { IsStrongPassword } from '../strong-password';

/** Proteção contra erro de digitação, e não uma regra das vagas. */
export const MAX_SIGNUP_SEATS = 999;

/** Um nome numa linha só, sem espaços sobrando. */
const Name = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  );

export class StartSignupDto {
  @Name()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @Email()
  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsStrongPassword()
  password: string;

  @Name()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  clinicName: string;

  @IsInt()
  @Min(1)
  @Max(MAX_SIGNUP_SEATS)
  seats: number;

  /** As versões dos três documentos que a pessoa leu e aceitou. */
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  acceptedVersionIds: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  captchaToken?: string;
}

/** O comprovante que a tela do cadastro recebeu. */
export class SignupTicketDto {
  @IsUUID()
  ticket: string;
}

export class ConfirmSignupDto extends SignupTicketDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: string;
}

export class ConfirmSignupLinkDto extends ResetTokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;
}

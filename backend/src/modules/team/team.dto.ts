import { ClinicRole } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { IsMobile } from '../auth/account/account.dto';
import {
  CodeDto,
  Email,
  MAX_TYPED,
  OneLine,
  ResetTokenDto,
} from '../auth/auth.dto';
import { MAX_SIGNUP_SEATS } from '../auth/signup/signup.dto';
import { IsStrongPassword } from '../auth/strong-password';

export class RoleDto {
  @IsEnum(ClinicRole)
  role: ClinicRole;
}

export class InvitePersonDto extends RoleDto {
  @OneLine()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @Email()
  @IsEmail()
  @MaxLength(254)
  email: string;

  /** Só vale para um dono. */
  @IsOptional()
  @IsBoolean()
  alsoAttends?: boolean;
}

export class TempPasswordDto {
  @IsStrongPassword()
  tempPassword: string;
}

export class CreateMemberDto extends InvitePersonDto {
  @IsStrongPassword()
  tempPassword: string;
}

/** A senha de quem está fazendo a mudança. */
export class OwnPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;
}

/** Exigir, ou deixar de exigir, o 2FA de um papel. */
export class TwoFactorRequirementDto extends OwnPasswordDto {
  @IsEnum(ClinicRole)
  role: ClinicRole;

  @IsBoolean()
  required: boolean;
}

export class RequestOwnershipDto extends OwnPasswordDto {
  /** O vínculo, na clínica, de quem vai receber o pedido. */
  @IsUUID()
  memberId: string;
}

/** Só o que mudou: o que não vem fica como está. */
export class UpdateInviteDto extends OwnPasswordDto {
  @OneLine()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  @Email()
  @ValidateIf((_, value) => value !== undefined)
  @IsEmail()
  @MaxLength(254)
  email?: string;
}

export class UpdateMemberDto extends UpdateInviteDto {
  /** Com ou sem máscara. Vazio apaga o celular. */
  @IsMobile()
  phone?: string | null;
}

export class AttendanceDto {
  @IsBoolean()
  alsoAttends: boolean;
}

export class IncreaseSeatsDto {
  /** Para quantas vagas. Só aumenta de uma em uma. */
  @IsInt()
  @Min(2)
  @Max(MAX_SIGNUP_SEATS)
  seats: number;
}

/** O link do convite. */
export class InviteTokenDto extends ResetTokenDto {}

class AcceptedVersionsDto extends InviteTokenDto {
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID(undefined, { each: true })
  acceptedVersionIds: string[];
}

export class AcceptInviteDto extends AcceptedVersionsDto {
  @OneLine()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  @IsStrongPassword()
  password: string;
}

export class AcceptWithAccountDto extends AcceptedVersionsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  captchaToken?: string;
}

export class AcceptWithCodeDto extends AcceptedVersionsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  ticket: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code: CodeDto['code'];
}

import { ClinicType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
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
  ValidateNested,
} from 'class-validator';
import { WeekdayDto } from '../clinic-settings/clinic-settings.dto';
import { Color, Text } from '../services/services.dto';
import { InvitePersonDto } from '../team/team.dto';

const oneLine = (text: string) => text.replace(/\s+/g, ' ');

export class ClinicTypeDto {
  @IsEnum(ClinicType, { message: 'Escolha o tipo da clínica.' })
  type: ClinicType;
}

export class OnboardingHoursDto {
  /** Só os dias que mudaram. */
  @IsArray()
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WeekdayDto)
  week: WeekdayDto[];
}

/** Os dados do perfil só valem para quem atende. */
const Attending = () => ValidateIf((dto: AttendingDto) => dto.alsoAttends);

export class AttendingDto {
  @IsBoolean()
  alsoAttends: boolean;

  @Text(oneLine)
  @Attending()
  @IsString()
  @IsNotEmpty({
    message: 'Digite como você quer aparecer na agenda e no link.',
  })
  @MaxLength(120)
  displayName?: string;

  @Text((text) => oneLine(text) || null)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  specialty?: string | null;

  @Color()
  @Attending()
  color?: string;
}

export class OnboardingServiceDto {
  /** O serviço que já existe. */
  @IsOptional()
  @IsUUID()
  id?: string | null;

  /** A sugestão de onde o serviço novo veio. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  suggestion?: string | null;

  @Text(oneLine)
  @IsString()
  @IsNotEmpty({ message: 'Digite o nome do serviço.' })
  @MaxLength(120)
  name: string;

  @IsInt()
  @Min(5)
  @Max(720)
  durationMinutes: number;

  @IsInt()
  @Min(0)
  @Max(9_999_999)
  priceCents: number;

  /** Marcado na lista. */
  @IsBoolean()
  isOffered: boolean;
}

export class OnboardingServicesDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => OnboardingServiceDto)
  services: OnboardingServiceDto[];
}

export class OnboardingInvitesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => InvitePersonDto)
  people: InvitePersonDto[];
}

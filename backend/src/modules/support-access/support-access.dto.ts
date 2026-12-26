import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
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
import { cleanText } from '../../common/validation/clean-text';
import { MAX_TYPED } from '../auth/auth.dto';

export class SwitchSupportAccessDto {
  /** O vínculo da pessoa com a clínica. */
  @IsUUID()
  memberId: string;
}

export class StartSupportAccessDto extends SwitchSupportAccessDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? cleanText(value) : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;

  /** A senha ou o código do 2FA: um dos dois. */
  @ValidateIf(({ code }: StartSupportAccessDto) => code === undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(MAX_TYPED)
  password?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  code?: string;

  /** Encerra o acesso que a mesma pessoa deixou aberto em outro aparelho. */
  @IsOptional()
  @IsBoolean()
  endOther?: boolean;
}

export class SupportHistoryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit = 20;
}

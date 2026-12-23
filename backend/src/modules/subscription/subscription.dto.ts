import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_SIGNUP_SEATS } from '../auth/signup/signup.dto';

/** Quem tem agenda: uma pessoa da equipe ou um convite pendente. */
export class SeatHolderDto {
  @IsIn(['member', 'invite'])
  kind: 'member' | 'invite';

  @IsUUID()
  id: string;
}

export class ChangeSeatsDto {
  @IsInt()
  @Min(1)
  @Max(MAX_SIGNUP_SEATS)
  seats: number;

  /** A quantidade que a pessoa viu na tela. */
  @IsInt()
  currentSeats: number;

  /** Só em somente leitura: quem perde a agenda. */
  @IsArray()
  @ArrayMaxSize(MAX_SIGNUP_SEATS)
  @ValidateNested({ each: true })
  @Type(() => SeatHolderDto)
  release: SeatHolderDto[];
}

export class TrialNoticeDto {
  @IsBoolean()
  dismissed: boolean;
}

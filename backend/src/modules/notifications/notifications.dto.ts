import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { cleanText } from '../../common/validation/clean-text';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_TABS,
  type NotificationCategory,
  type NotificationTab,
} from './notification-types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
/** Bem mais que uma página: só para não aceitar uma lista sem fim. */
const MAX_IDS = 200;

export class ListNotificationsDto {
  @IsOptional()
  @IsIn(NOTIFICATION_TABS)
  tab: NotificationTab = 'all';

  @IsOptional()
  @IsIn(NOTIFICATION_CATEGORIES)
  category?: NotificationCategory;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? cleanText(value) : value,
  )
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Os dias do período, no fuso da clínica. */
  @IsOptional()
  @Matches(DAY)
  from?: string;

  @IsOptional()
  @Matches(DAY)
  to?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;
}

export class NotificationIdsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_IDS)
  @IsUUID(undefined, { each: true })
  ids: string[];
}

export class ReadNotificationsDto extends NotificationIdsDto {
  @IsBoolean()
  isRead: boolean;
}

export class SnoozeNotificationsDto extends NotificationIdsDto {
  /** A data e a hora do relógio da clínica: `2026-12-23T09:00`. */
  @Matches(LOCAL_TIME)
  until: string;
}

export class UndoGroupDto {
  /** Sem teto: "Marcar todos" e "Limpar lidos" mudam quantos houver. */
  @IsArray()
  @ArrayNotEmpty()
  @IsUUID(undefined, { each: true })
  ids: string[];

  @IsBoolean()
  isRead: boolean;

  @IsOptional()
  @IsDateString()
  snoozedUntil?: string | null;
}

export class UndoNotificationsDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_IDS)
  @ValidateNested({ each: true })
  @Type(() => UndoGroupDto)
  undo: UndoGroupDto[];
}

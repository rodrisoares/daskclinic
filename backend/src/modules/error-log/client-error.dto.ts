import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { ENDPOINT_MAX, MESSAGE_MAX, STACK_MAX } from './error-log.service';

/**
 * Onde o erro apareceu: na tela, com a moldura de pé (`screen`), na página
 * inteira (`page`) ou solto, sem derrubar nada (`loose`).
 */
export const CLIENT_ERROR_KINDS = ['screen', 'page', 'loose'] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

/** Um erro do front, como o navegador o manda. */
export class ClientErrorDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(MESSAGE_MAX)
  message!: string;

  @IsOptional()
  @IsString()
  @MaxLength(STACK_MAX)
  stack?: string;

  /** O caminho da tela, sem a busca nem o `#`. */
  @IsString()
  @MaxLength(ENDPOINT_MAX)
  @Matches(/^\/[^?#\s]*$/)
  path!: string;

  @IsIn(CLIENT_ERROR_KINDS)
  kind!: ClientErrorKind;
}

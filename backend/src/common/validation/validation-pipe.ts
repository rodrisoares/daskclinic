import { ValidationPipe } from '@nestjs/common';
import { validationExceptionFactory } from './validation-messages';

/**
 * A validação de toda entrada da API, pelos DTOs com o class-validator:
 * - campo que o DTO não declara é recusado (`forbidNonWhitelisted`);
 * - os valores viram os tipos do DTO (`transform`);
 * - a recusa sai como 400 `VALIDATION_ERROR`, com as mensagens em português
 *   por campo em `details.fields`.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: validationExceptionFactory,
  });
}

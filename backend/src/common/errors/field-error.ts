import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes';

/** Uma recusa de um campo, no mesmo formato das recusas dos DTOs. */
export const fieldError = (
  field: string,
  message: string,
  code: ErrorCode = ErrorCode.VALIDATION_ERROR,
): DomainException => fieldErrors({ [field]: message }, code);

/** O mesmo, em mais de um campo. A mensagem do erro é a do primeiro. */
export const fieldErrors = (
  problems: Record<string, string>,
  code: ErrorCode = ErrorCode.VALIDATION_ERROR,
): DomainException => {
  const entries = Object.entries(problems);
  return new DomainException({
    ...{ code, message: entries[0][1] },
    details: {
      fields: Object.fromEntries(
        entries.map(([field, message]) => [field, [message]]),
      ),
      validation: entries.map(([field, message]) => `${field}: ${message}`),
    },
  });
};

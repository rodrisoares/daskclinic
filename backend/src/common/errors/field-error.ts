import { DomainException } from './domain.exception';
import { ErrorCode } from './error-codes';

/** Uma recusa de um campo, no mesmo formato das recusas dos DTOs. */
export const fieldError = (
  field: string,
  message: string,
  code: ErrorCode = ErrorCode.VALIDATION_ERROR,
): DomainException =>
  new DomainException({
    ...{ code, message },
    details: {
      fields: { [field]: [message] },
      validation: [`${field}: ${message}`],
    },
  });

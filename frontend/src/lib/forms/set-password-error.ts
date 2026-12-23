import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ApiError } from '@/lib/api/api-error';
import { setFormApiError } from './set-form-api-error';

/** Como o `setFormApiError()`, com a senha recusada embaixo do campo dela. */
export function setPasswordError<
  Values extends FieldValues & { password: string },
  Output,
>(form: UseFormReturn<Values, unknown, Output>, error: unknown): void {
  if (error instanceof ApiError && error.code === 'INVALID_PASSWORD') {
    form.setError(
      'password' as Path<Values>,
      { type: 'api', message: 'Senha incorreta.' },
      { shouldFocus: true },
    );
  } else setFormApiError(form, error);
}

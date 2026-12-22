import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ApiError, errorMessage } from '@/lib/api/api-error';

/**
 * Mostra no formulário a recusa da API: embaixo de cada campo, ou em cima
 * quando ela é do formulário todo ou de um campo que a tela não tem.
 */
export function setFormApiError<Values extends FieldValues, Output>(
  form: UseFormReturn<Values, unknown, Output>,
  error: unknown,
): void {
  const values = form.getValues();
  const fields = Object.entries(error instanceof ApiError ? error.fields : {});
  const known = fields.filter(([path]) => path.split('.')[0] in values);

  known.forEach(([path, message], index) => {
    form.setError(
      path as Path<Values>,
      { type: 'api', message },
      { shouldFocus: index === 0 },
    );
  });
  if (known.length > 0 && known.length === fields.length) return;
  form.setError('root', {
    // O texto da API para um campo de fora traz o nome técnico dele.
    message: fields.length
      ? 'Alguns dados foram recusados. Confira e tente de novo.'
      : errorMessage(error),
  });
}

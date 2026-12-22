import { z } from 'zod';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { authApi } from '@/lib/session/session-api';
import {
  APP_CODE_HINT,
  APP_CODE_INCOMPLETE,
  APP_CODE_WRONG,
} from '@/lib/session/two-factor-messages';
import { cn } from '@/lib/utils';

const schema = z.object({
  code: z.string().length(6, APP_CODE_INCOMPLETE),
});

interface TypeAppCodeProps {
  /** Na página, e não no cartão da entrada: botões menores, à esquerda. */
  compact?: boolean;
  onBack: () => void;
  onEnabled: (codes: string[]) => void;
  /** A chave não vale mais: começar de novo. */
  onRestart: (message: string) => void;
  /** Ela já foi ligada em outra aba ou aparelho. */
  onAlreadyEnabled: () => Promise<void>;
}

/** Etapa 2: o primeiro código prova que o aplicativo guardou a chave. */
export function TypeAppCode({
  compact = false,
  onBack,
  onEnabled,
  onRestart,
  onAlreadyEnabled,
}: TypeAppCodeProps) {
  const form = useZodForm(schema, { code: '' });
  const size = compact ? 'lg' : 'xl';
  return (
    <Form
      form={form}
      className={compact ? 'max-w-[360px]' : undefined}
      onSubmit={async ({ code }) => {
        try {
          onEnabled((await authApi.enableTwoFactor(code)).recoveryCodes);
        } catch (error) {
          const reason = error instanceof ApiError ? error.code : '';
          if (reason === 'TWO_FACTOR_SETUP_MISSING') {
            onRestart(errorMessage(error));
            return;
          }
          if (reason === 'TWO_FACTOR_ALREADY_ENABLED') {
            await onAlreadyEnabled();
            return;
          }
          form.setError(
            'code',
            {
              type: 'api',
              message:
                reason === 'TWO_FACTOR_CODE_INVALID'
                  ? APP_CODE_WRONG
                  : errorMessage(error),
            },
            { shouldFocus: true },
          );
        }
      }}
    >
      <CodeField
        control={form.control}
        name="code"
        kind="app"
        label="Código de 6 números do app"
        hint={APP_CODE_HINT}
      />
      <div className="flex gap-2.5">
        <Button
          variant="secondary"
          size={size}
          className="w-auto"
          onClick={onBack}
        >
          <Icon name="arrowLeft" size={compact ? 16 : 18} strokeWidth={2} />
          Voltar
        </Button>
        <Button
          type="submit"
          size={size}
          className={cn('w-auto', !compact && 'flex-1')}
          loading={form.formState.isSubmitting}
          loadingText="Verificando..."
        >
          {compact ? 'Verificar' : 'Verificar o código'}
        </Button>
      </div>
    </Form>
  );
}

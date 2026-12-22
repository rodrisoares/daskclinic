import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { NewPasswordFields } from '@/components/form/password-rules';
import { PasswordField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import { SESSIONS_KEY } from '@/lib/account/account-api';
import { ApiError } from '@/lib/api/api-error';
import { checkConfirmation, newPasswordFields } from '@/lib/forms/new-password';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import { SectionCard } from './section-card';

const REUSED = 'A senha nova precisa ser diferente da atual.';

const schema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Digite a senha atual para confirmar que é você.'),
    ...newPasswordFields,
    signOutOthers: z.boolean(),
  })
  .superRefine((values, context) => {
    if (values.newPassword && values.newPassword === values.currentPassword) {
      context.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: REUSED,
      });
    }
    checkConfirmation(values, context);
  });

const EMPTY = {
  currentPassword: '',
  newPassword: '',
  confirmation: '',
  signOutOthers: true,
};

/** A troca da senha por quem está no sistema. */
export function PasswordSection() {
  const { session, reload } = useSession();
  const client = useQueryClient();
  const notify = useNotify();
  const form = useZodForm(schema, EMPTY);
  const changedAt = session?.user.passwordChangedAt;

  return (
    <SectionCard
      title="Senha"
      description={`${
        changedAt
          ? `Última troca em ${new Date(changedAt).toLocaleDateString('pt-BR')}. `
          : ''
      }Use uma senha que você não usa em outro lugar.`}
    >
      <Form
        form={form}
        onSubmit={async (values) => {
          try {
            await authApi.changePassword(
              values.currentPassword,
              values.newPassword,
              values.signOutOthers,
            );
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'INVALID_PASSWORD') {
              form.setError(
                'currentPassword',
                { type: 'api', message: 'Senha incorreta.' },
                { shouldFocus: true },
              );
            } else if (code === 'PASSWORD_REUSED') {
              form.setError(
                'newPassword',
                { type: 'api', message: REUSED },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
            return;
          }
          form.reset(EMPTY);
          notify.success(
            `Senha trocada. Mandamos um aviso de segurança para ${session?.user.email}.`,
          );
          void client.invalidateQueries({ queryKey: SESSIONS_KEY });
          await reload();
        }}
      >
        <div className="flex max-w-[460px] flex-col gap-4">
          <PasswordField
            control={form.control}
            name="currentPassword"
            label="Senha atual"
            autoComplete="current-password"
          />
          <NewPasswordFields control={form.control} boxed />
          <CheckboxField
            control={form.control}
            name="signOutOthers"
            label="Sair dos outros aparelhos"
            hint="Este aparelho continua conectado."
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-overlay-divider pt-3.5">
          <Button
            type="submit"
            loading={form.formState.isSubmitting}
            loadingText="Trocando..."
          >
            Trocar a senha
          </Button>
          <span className="text-[13px] text-subtle">
            Ao trocar, mandamos um aviso de segurança para o seu e-mail.
          </span>
        </div>
      </Form>
    </SectionCard>
  );
}

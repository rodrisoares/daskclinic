import { z } from 'zod';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api/api-error';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { authApi } from '@/lib/session/session-api';
import type { TwoFactorSetup } from '@/lib/session/session-api';

const schema = z.object({
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

/** A senha antes do QR code, para quem abriu a página de novo sem sair. */
export function SetupPasswordForm({
  onConfirmed,
  onAlreadyEnabled,
}: {
  onConfirmed: (setup: TwoFactorSetup) => void;
  onAlreadyEnabled: () => Promise<void>;
}) {
  const form = useZodForm(schema, { password: '' });
  return (
    <Form
      form={form}
      onSubmit={async ({ password }) => {
        try {
          onConfirmed(await authApi.startTwoFactor(password));
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.code === 'TWO_FACTOR_ALREADY_ENABLED'
          ) {
            await onAlreadyEnabled();
          } else setPasswordError(form, error);
        }
      }}
    >
      <PasswordField
        control={form.control}
        name="password"
        label="Sua senha, para confirmar"
        autoComplete="current-password"
      />
      <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
        Continuar
      </Button>
    </Form>
  );
}

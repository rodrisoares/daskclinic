import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { z } from 'zod';
import { CodeField } from '@/components/form/code-field';
import type { CodeKind } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { ApiError } from '@/lib/api/api-error';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  APP_CODE_INCOMPLETE,
  APP_CODE_WRONG,
  RECOVERY_CODE_INCOMPLETE,
  USE_APP_CODE,
  USE_RECOVERY_CODE,
} from '@/lib/session/two-factor-messages';

export interface Identity {
  password: string;
  /** Vazio quando a janela não pede o código. */
  code: string;
}

const CODES = {
  app: {
    label: 'Código de 6 números do app',
    other: USE_RECOVERY_CODE,
    schema: z.string().length(6, APP_CODE_INCOMPLETE),
  },
  recovery: {
    label: 'Código de recuperação',
    other: USE_APP_CODE,
    schema: z.string().length(9, RECOVERY_CODE_INCOMPLETE),
  },
};

interface ConfirmIdentityDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  /** O nome do campo da senha, e o erro dele vazio. */
  passwordLabel?: string;
  passwordRequired?: string;
  /** Pede também o código do aplicativo, ou um de recuperação. */
  withCode?: boolean;
  /** A ação. A recusa da senha ou do código volta para o campo. */
  onConfirm: (identity: Identity) => Promise<void>;
}

/** A senha, e o código se a ação pedir, antes de mexer na proteção da conta. */
export function ConfirmIdentityDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  danger = false,
  passwordLabel = 'Senha atual',
  passwordRequired = 'Digite a senha atual para confirmar que é você.',
  withCode = false,
  onConfirm,
}: ConfirmIdentityDialogProps) {
  const id = useId();
  const [kind, setKind] = useState<CodeKind>('app');
  const schema = z.object({
    password: z.string().min(1, passwordRequired),
    code: withCode ? CODES[kind].schema : z.string(),
  });
  const form = useZodForm(schema, { password: '', code: '' });
  const { isSubmitting, isDirty } = form.formState;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width={520}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button
            type="submit"
            form={id}
            variant={danger ? 'danger' : 'primary'}
            loading={isSubmitting}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async (identity) => {
          try {
            await onConfirm(identity);
          } catch (error) {
            const reason = error instanceof ApiError ? error.code : '';
            if (reason === 'INVALID_PASSWORD') {
              form.setError(
                'password',
                { type: 'api', message: 'Senha incorreta.' },
                { shouldFocus: true },
              );
            } else if (withCode && reason === 'TWO_FACTOR_CODE_INVALID') {
              form.setError(
                'code',
                {
                  type: 'api',
                  message:
                    kind === 'app'
                      ? APP_CODE_WRONG
                      : (error as ApiError).message,
                },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
          }
        }}
      >
        <div className="text-sm leading-normal text-label">{description}</div>
        <PasswordField
          control={form.control}
          name="password"
          label={passwordLabel}
          autoComplete="current-password"
        />
        {withCode && (
          <div className="flex flex-col items-start gap-1.5">
            <CodeField
              key={kind}
              control={form.control}
              name="code"
              kind={kind}
              label={CODES[kind].label}
              className="w-full"
            />
            <Button
              variant="link"
              size="sm"
              className="underline"
              onClick={() => {
                form.resetField('code');
                setKind(kind === 'app' ? 'recovery' : 'app');
              }}
            >
              {CODES[kind].other}
            </Button>
          </div>
        )}
      </Form>
    </Modal>
  );
}

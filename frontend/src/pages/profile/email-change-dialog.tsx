import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { PasswordField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { useNotify } from '@/hooks/use-notify';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { accountApi } from '@/lib/account/account-api';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { email } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { useSession } from '@/lib/session/session';
import { isChangeGone } from './use-email-change';
import type { EmailChangeControl } from './use-email-change';

const INVALID_EMAIL = 'Digite um e-mail válido e diferente do atual.';
const CODE_TRIES = 5;

const askSchema = (current: string) =>
  z.object({
    newEmail: email(INVALID_EMAIL, INVALID_EMAIL).refine(
      (value) => value !== current.toLowerCase(),
      INVALID_EMAIL,
    ),
    password: z
      .string()
      .min(1, 'Digite a senha atual para confirmar que é você.'),
  });

const codeSchema = z.object({
  code: z.string().length(6, 'Digite os 6 dígitos do código.'),
});

/** "0:42" */
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const codeOf = (error: unknown) =>
  error instanceof ApiError ? error.code : '';

/** O pedido de outro código, com a contagem até ele liberar. */
function Resend({
  change,
  onSent,
  onGone,
}: {
  change: EmailChangeControl;
  onSent: () => void;
  onGone: (error: unknown) => void;
}) {
  const notify = useNotify();
  const [sending, setSending] = useState(false);
  const left = useSecondsLeft(change.resendAt);

  const resend = async () => {
    setSending(true);
    try {
      change.store(await accountApi.resendEmailCode());
      onSent();
      notify.success('Código reenviado. O anterior deixou de valer.');
    } catch (error) {
      if (isChangeGone(error)) onGone(error);
      else {
        notify.apiError(error);
        void change.refresh();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <p className="text-xs leading-normal text-subtle">
        Não chegou? Dá para pedir outro código 60 segundos depois do envio, no
        máximo 3 por hora.
        {left > 0 && ` O reenvio libera em ${clock(left)}.`}
      </p>
      {left === 0 && (
        <Button
          variant="link"
          size="sm"
          loading={sending}
          loadingText="Reenviando..."
          onClick={() => void resend()}
        >
          Reenviar o código
        </Button>
      )}
    </div>
  );
}

interface EmailChangeDialogProps {
  open: boolean;
  onClose: () => void;
  change: EmailChangeControl;
  /** Se a janela já pergunta antes de sair da tela. */
  onGuardChange: (guards: boolean) => void;
}

/**
 * A troca do e-mail de acesso, em dois passos. Com uma troca aguardando, abre
 * direto no código. O e-mail só muda no segundo passo.
 */
export function EmailChangeDialog({
  open,
  onClose,
  change,
  onGuardChange,
}: EmailChangeDialogProps) {
  const { session, refreshed } = useSession();
  const notify = useNotify();
  const formId = useId();
  const current = session?.user.email ?? '';
  const [schema] = useState(() => askSchema(current));
  const ask = useZodForm(schema, { newEmail: '', password: '' });
  const confirm = useZodForm(codeSchema, { code: '' });
  // Ao fechar, a janela não muda de passo enquanto some.
  const [step, setStep] = useState<1 | 2>(change.pending ? 2 : 1);
  const [newEmail, setNewEmail] = useState(change.pending?.newEmail ?? '');

  const onGone = (error: unknown) => {
    onClose();
    notify.error(errorMessage(error));
    void change.refresh();
  };

  const busy =
    ask.formState.isSubmitting ||
    confirm.formState.isSubmitting ||
    change.canceling;
  const dirty = step === 1 && ask.formState.isDirty;
  const guards = open && (dirty || busy);
  useEffect(() => {
    onGuardChange(guards);
  }, [guards, onGuardChange]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={`Passo ${step} de 2`}
      title="Trocar o e-mail de acesso"
      closeLabel={
        step === 1 ? 'Fechar sem trocar' : 'Fechar e confirmar depois'
      }
      width={520}
      dirty={dirty}
      busy={busy}
      footer={
        step === 1 ? (
          <>
            <ModalCancel busy={busy} />
            <Button
              type="submit"
              form={`${formId}-ask`}
              loading={busy}
              loadingText="Enviando..."
            >
              <Icon name="mail" size={16} />
              Enviar o código
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="link"
              className="underline max-md:basis-full md:mr-auto"
              loading={change.canceling}
              onClick={() =>
                void change.cancel().then((gone) => gone && onClose())
              }
            >
              Cancelar a troca
            </Button>
            <ModalCancel busy={busy}>Confirmar depois</ModalCancel>
            <Button
              type="submit"
              form={`${formId}-code`}
              loading={confirm.formState.isSubmitting}
              loadingText="Confirmando..."
            >
              Confirmar e trocar
            </Button>
          </>
        )
      }
    >
      {step === 1 ? (
        <Form
          id={`${formId}-ask`}
          form={ask}
          onSubmit={async (values) => {
            // Vazio, o campo já teria sido recusado.
            const address = values.newEmail ?? '';
            try {
              change.store(
                await accountApi.startEmailChange(address, values.password),
              );
              setNewEmail(address);
              setStep(2);
            } catch (error) {
              const code = codeOf(error);
              if (code === 'INVALID_PASSWORD') {
                ask.setError(
                  'password',
                  { type: 'api', message: 'Senha incorreta.' },
                  { shouldFocus: true },
                );
              } else if (code === 'EMAIL_UNCHANGED') {
                ask.setError(
                  'newEmail',
                  { type: 'api', message: INVALID_EMAIL },
                  { shouldFocus: true },
                );
              } else setFormApiError(ask, error);
            }
          }}
        >
          <p className="text-sm leading-normal wrap-anywhere text-label">
            Mandamos um código de 6 dígitos para o e-mail novo. A troca só vale
            depois que você digitar o código. Até lá, você continua entrando com{' '}
            {current}. Depois da troca, o e-mail antigo recebe um aviso de
            segurança com o link “não fui eu”.
          </p>
          <TextField
            control={ask.control}
            name="newEmail"
            type="email"
            label="E-mail novo"
            autoComplete="off"
            hint="O código vale 15 minutos, com 5 tentativas."
          />
          <PasswordField
            control={ask.control}
            name="password"
            label="Senha atual"
            autoComplete="current-password"
          />
        </Form>
      ) : (
        <Form
          id={`${formId}-code`}
          form={confirm}
          onSubmit={async ({ code }) => {
            try {
              const next = await accountApi.confirmEmailChange(code);
              change.store({ pending: null });
              refreshed(next);
              onClose();
              notify.success(
                `E-mail trocado. Agora você entra com ${next.user.email}. Mandamos um aviso de segurança para ${current}, com o link “não fui eu”.`,
              );
            } catch (error) {
              if (isChangeGone(error)) {
                onGone(error);
                return;
              }
              const left = (
                (error instanceof ApiError ? error.details : null) as {
                  attemptsLeft?: number;
                } | null
              )?.attemptsLeft;
              const isWrong = codeOf(error) === 'EMAIL_CODE_INVALID';
              confirm.setError(
                'code',
                {
                  type: 'api',
                  message:
                    isWrong && left !== undefined
                      ? `Código incorreto. ${left === 1 ? 'Resta' : 'Restam'} ${left} de ${CODE_TRIES} tentativas.`
                      : errorMessage(error),
                },
                { shouldFocus: true },
              );
            }
          }}
        >
          <p className="text-sm leading-normal wrap-anywhere text-label">
            Enviamos um código de 6 dígitos para{' '}
            <strong className="font-semibold text-foreground">
              {newEmail}
            </strong>
            . Ele vale 15 minutos, com 5 tentativas.
          </p>
          <CodeField
            control={confirm.control}
            name="code"
            kind="app"
            label="Código do e-mail novo"
            className="md:max-w-[300px]"
          />
          <Resend
            key={change.resendAt}
            change={change}
            onSent={() => confirm.reset()}
            onGone={onGone}
          />
        </Form>
      )}
    </Modal>
  );
}

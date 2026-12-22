import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { Form } from '@/components/form/form';
import { TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { ApiError } from '@/lib/api/api-error';
import { formatTime } from '@/lib/format/format';
import { email } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { authApi } from '@/lib/session/session-api';

const schema = z.object({
  email: email(
    'Digite o e-mail da sua conta.',
    'Confira o e-mail: falta o @ ou o domínio, como em nome@exemplo.com.',
  ),
});

/** Até um minuto é a espera entre dois pedidos. Mais que isso, o limite da hora. */
const RESEND_WAIT_SECONDS = 60;

interface Sent {
  email: string;
  /** Quando dá para pedir de novo, em milissegundos. */
  until: number;
  /** Os 3 pedidos da hora acabaram. */
  limited: boolean;
}

const sentTo = (address: string, retryInSeconds: number): Sent => ({
  email: address,
  until: Date.now() + retryInSeconds * 1000,
  limited: retryInSeconds > RESEND_WAIT_SECONDS,
});

function BackToLogin({ address }: { address?: string }) {
  return (
    <Link
      to={ENTRY.login}
      state={{ email: address }}
      className="self-center text-sm text-link underline hover:no-underline"
    >
      Voltar para entrar
    </Link>
  );
}

function AskForLink({
  given,
  onSent,
}: {
  given: string;
  onSent: (sent: Sent) => void;
}) {
  const form = useZodForm(schema, { email: given });
  return (
    <>
      <EntryHeading icon="key" title="Esqueci a senha">
        Digite o e-mail da sua conta. Enviamos um link para você criar uma senha
        nova.
      </EntryHeading>
      <Form
        form={form}
        className="gap-5"
        onSubmit={async (values) => {
          const address = values.email ?? '';
          try {
            const answer = await authApi.forgotPassword(address);
            onSent(sentTo(address, answer.retryInSeconds));
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        <TextField
          control={form.control}
          name="email"
          label="E-mail"
          type="email"
          autoComplete="email"
        />
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Enviando..."
        >
          Enviar o link
        </Button>
      </Form>
      <BackToLogin />
    </>
  );
}

/** "0:58" */
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

function LinkSent({
  sent,
  onSent,
  onChangeEmail,
}: {
  sent: Sent;
  onSent: (sent: Sent) => void;
  onChangeEmail: () => void;
}) {
  const notify = useNotify();
  const left = useSecondsLeft(sent.until);
  const [sending, setSending] = useState(false);
  const waiting = left > 0;

  const resend = async () => {
    setSending(true);
    try {
      const answer = await authApi.forgotPassword(sent.email);
      onSent(sentTo(sent.email, answer.retryInSeconds));
      notify.success(
        'Pedido enviado de novo. Se houver uma conta, o link novo chega em instantes e o anterior deixa de valer.',
      );
    } catch (error) {
      const wait =
        error instanceof ApiError &&
        (error.details as { retryInSeconds?: number } | null)?.retryInSeconds;
      if (wait) onSent(sentTo(sent.email, wait));
      else notify.apiError(error);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <EntryHeading
        icon="mail"
        tone="success"
        title="Confira o seu e-mail"
        announce
      >
        Se houver uma conta com{' '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {sent.email}
        </strong>
        , enviamos um link para criar uma senha nova. Ele vale 1 hora e funciona
        uma vez só.
      </EntryHeading>
      <EntryNote>
        Não chegou em alguns minutos? Confira o spam e as promoções, ou peça de
        novo.
      </EntryNote>
      <div className="flex flex-col items-center gap-1.5 text-center">
        {waiting && sent.limited ? (
          <p
            role="status"
            className="max-w-[340px] text-[13px] leading-[1.45] text-warning-soft-text"
          >
            Você já pediu 3 vezes na última hora. Peça de novo a partir das{' '}
            {formatTime(new Date(sent.until))}.
          </p>
        ) : (
          <>
            <Button
              variant="secondary"
              size="sm"
              disabled={waiting}
              loading={sending}
              loadingText="Reenviando..."
              onClick={() => void resend()}
            >
              <Icon
                name={waiting ? 'clock' : 'redo'}
                size={16}
                strokeWidth={2}
              />
              Reenviar o link
            </Button>
            {waiting && (
              <span className="text-[13px] text-muted-foreground">
                Você pode pedir de novo em {clock(left)}.
              </span>
            )}
          </>
        )}
        <span className="text-xs text-muted-foreground">
          Dá para pedir de novo a cada 60 segundos, até 3 vezes por hora.
        </span>
        <button
          type="button"
          onClick={onChangeEmail}
          className="min-h-8 text-sm font-medium text-link underline hover:no-underline"
        >
          Usar outro e-mail
        </button>
        <BackToLogin address={sent.email} />
      </div>
    </>
  );
}

export function ForgotPasswordPage() {
  const location = useLocation();
  const [given, setGiven] = useState(
    () => (location.state as { email?: string } | null)?.email ?? '',
  );
  const [sent, setSent] = useState<Sent | null>(null);

  return (
    <EntryPage title={sent ? 'Confira o seu e-mail' : 'Esqueci a senha'}>
      {sent ? (
        <LinkSent
          sent={sent}
          onSent={setSent}
          onChangeEmail={() => {
            setGiven('');
            setSent(null);
          }}
        />
      ) : (
        <AskForLink given={given} onSent={setSent} />
      )}
    </EntryPage>
  );
}

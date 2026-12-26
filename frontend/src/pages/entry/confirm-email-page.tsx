import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryPage } from '@/components/entry/entry-page';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { useNotify } from '@/hooks/use-notify';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { formatDate, formatTime } from '@/lib/format/format';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import {
  clockTime,
  dayOf,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { clinicArticle } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { signupApi } from '@/lib/session/session-api';
import type { PendingSignup, SignupConfirmed } from '@/lib/session/session-api';
import { forgetSignup, readSignupTicket } from '@/lib/session/signup-memory';
import { signupKey } from './signup-query';

const LINK = 'text-sm text-link underline hover:no-underline';

const codeSchema = z.object({
  code: z.string().length(6, 'Digite os 6 números do código.'),
});
const passwordSchema = z.object({
  password: z.string().min(1, 'Digite a sua senha.'),
});

/** "0:42" */
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

const codeOf = (error: unknown) =>
  error instanceof ApiError ? error.code : '';
const isGone = (error: unknown) =>
  codeOf(error) === 'SIGNUP_MISSING' || codeOf(error) === 'VALIDATION_ERROR';

const EXPIRED =
  'Este código venceu: cada código vale 15 minutos. Peça um novo abaixo; o anterior deixa de valer.';
const NO_ATTEMPTS =
  'Foram 5 tentativas erradas e este código deixou de valer. Peça um novo abaixo.';

function codeProblem(error: unknown): string {
  const left = (
    (error instanceof ApiError ? error.details : null) as {
      attemptsLeft?: number;
    } | null
  )?.attemptsLeft;
  switch (codeOf(error)) {
    case 'EMAIL_CODE_EXPIRED':
      return left === 0 ? NO_ATTEMPTS : EXPIRED;
    case 'EMAIL_CODE_INVALID':
      if (left === undefined) break;
      return left === 0
        ? NO_ATTEMPTS
        : `Código incorreto. Confira o último e-mail que enviamos. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}; depois, este código deixa de valer.`;
  }
  return errorMessage(error);
}

/** Venceu, já foi usado ou foi confirmado em outro lugar: o texto é um só. */
function Gone() {
  return (
    <>
      <EntryHeading
        icon="clock"
        tone="warning"
        title="Este cadastro não está mais aberto"
        announce
      >
        O link vale 24 horas e funciona uma vez só. Se você já confirmou o
        e-mail, é só entrar.
      </EntryHeading>
      <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
        Entrar
      </Link>
      <Link
        to={ENTRY.signup}
        className={buttonStyles({ variant: 'secondary', size: 'xl' })}
      >
        Fazer o cadastro de novo
      </Link>
    </>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="flex justify-center py-12 text-link">
      <Spinner className="size-6" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

function Resend({
  pending,
  resendAt,
  onSent,
  onGone,
  refresh,
}: {
  pending: PendingSignup;
  /** Quando dá para pedir outro, em milissegundos. */
  resendAt: number;
  onSent: (next: PendingSignup) => void;
  onGone: () => void;
  refresh: () => void;
}) {
  const notify = useNotify();
  const [sending, setSending] = useState(false);
  const left = useSecondsLeft(resendAt);
  const isFull = pending.sendsLeft === 0 && left > 0;

  const resend = async () => {
    setSending(true);
    try {
      onSent(await signupApi.resend(pending.ticket));
      notify.success(
        `Enviamos um código novo para ${pending.email}. O anterior deixou de valer.`,
      );
    } catch (error) {
      if (isGone(error)) onGone();
      else {
        notify.apiError(error);
        refresh();
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {isFull ? (
        <p
          role="status"
          className="max-w-[340px] text-center text-[13px] leading-[1.45] text-warning-soft-text"
        >
          Você já pediu 3 códigos novos na última hora. Peça outro a partir das{' '}
          {formatTime(new Date(resendAt))}, ou use o link do e-mail, que vale 24
          horas.
        </p>
      ) : (
        <>
          <Button
            variant="secondary"
            size="sm"
            disabled={left > 0}
            loading={sending}
            loadingText="Reenviando..."
            onClick={() => void resend()}
          >
            <Icon
              name={left > 0 ? 'clock' : 'redo'}
              size={16}
              strokeWidth={2}
            />
            Reenviar o código
          </Button>
          {left > 0 && (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              Você pode pedir outro em {clock(left)}.
            </span>
          )}
        </>
      )}
      <span className="text-center text-xs text-muted-foreground">
        Dá para pedir outro a cada 60 segundos, até 3 vezes por hora.
      </span>
    </>
  );
}

interface ConfirmProps {
  onDone: (result: SignupConfirmed) => void;
}

/** O código digitado na tela em que o cadastro foi feito. */
function ConfirmByCode({ ticket, onDone }: ConfirmProps & { ticket: string }) {
  const client = useQueryClient();
  const { opened } = useSession();
  const [gone, setGone] = useState(false);
  const form = useZodForm(codeSchema, { code: '' });
  const query = useQuery({
    queryKey: signupKey(ticket),
    queryFn: () => signupApi.status(ticket),
    staleTime: Infinity,
    enabled: !gone,
  });

  if (gone || isGone(query.error)) return <Gone />;
  const { data: pending } = query;
  if (!pending) {
    return query.isError ? (
      <ErrorState
        description={errorMessage(query.error)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    ) : (
      <Loading label="Conferindo o cadastro..." />
    );
  }
  const resendAt = pending.resendInSeconds
    ? query.dataUpdatedAt + pending.resendInSeconds * 1000
    : 0;

  return (
    <>
      <EntryHeading icon="mail" title="Confirme o seu e-mail">
        Enviamos um código de 6 números para{' '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {pending.email}
        </strong>
        .
      </EntryHeading>
      <Form
        form={form}
        className="gap-5"
        onSubmit={async ({ code }) => {
          try {
            await opened();
            onDone(await signupApi.confirm(ticket, code));
          } catch (error) {
            if (isGone(error)) {
              setGone(true);
              return;
            }
            form.resetField('code');
            form.setError(
              'code',
              { type: 'api', message: codeProblem(error) },
              { shouldFocus: true },
            );
          }
        }}
      >
        <CodeField
          control={form.control}
          name="code"
          kind="app"
          label="Código de 6 números"
          hint="O código vale 15 minutos, com 5 tentativas. Também dá para clicar no link do e-mail, que vale 24 horas."
        />
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Confirmando..."
        >
          Confirmar o e-mail
        </Button>
      </Form>
      <div className="flex flex-col items-center gap-2 border-t border-surface-border pt-4">
        <p className="text-sm text-subtle">
          Não chegou? Confira o spam e as promoções.
        </p>
        <Resend
          key={resendAt}
          {...{ pending, resendAt }}
          onSent={(next) => {
            client.setQueryData(signupKey(ticket), next);
            form.reset();
          }}
          onGone={() => setGone(true)}
          refresh={() => void query.refetch()}
        />
        <Link to={ENTRY.signup} className={LINK}>
          Errou o e-mail? Corrija aqui
        </Link>
        <p className="mt-1 text-center text-[13px] leading-[1.45] text-muted-foreground">
          Se este e-mail já tiver uma conta, ele recebe um aviso com o link para
          entrar, e não um código.
        </p>
      </div>
    </>
  );
}

/** Pelo link do e-mail, talvez em outro aparelho: a senha diz quem é. */
function ConfirmByLink({ token, onDone }: ConfirmProps & { token: string }) {
  const { opened } = useSession();
  const [gone, setGone] = useState(false);
  const form = useZodForm(passwordSchema, { password: '' });
  const preview = useQuery({
    queryKey: ['signup-link', token],
    queryFn: () => signupApi.previewLink(token),
    staleTime: Infinity,
    gcTime: 0,
    enabled: !gone,
  });

  if (gone || isGone(preview.error)) return <Gone />;
  if (!preview.data) {
    return preview.isError ? (
      <ErrorState
        description={errorMessage(preview.error)}
        retrying={preview.isFetching}
        onRetry={() => void preview.refetch()}
      />
    ) : (
      <Loading label="Conferindo o link..." />
    );
  }
  const { email, clinicName } = preview.data;

  return (
    <>
      <EntryHeading icon="mail" title="Confirme o seu e-mail">
        Digite a senha que você criou no cadastro{' '}
        {clinicArticle(clinicName) ? 'da' : 'de'}{' '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {clinicName}
        </strong>
        , com o e-mail{' '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {email}
        </strong>
        .
      </EntryHeading>
      <Form
        form={form}
        onSubmit={async ({ password }) => {
          try {
            await opened();
            onDone(await signupApi.confirmLink(token, password));
          } catch (error) {
            if (isGone(error)) {
              setGone(true);
              return;
            }
            form.resetField('password');
            if (codeOf(error) === 'INVALID_PASSWORD') {
              form.setError(
                'password',
                { type: 'api', message: errorMessage(error) },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
          }
        }}
      >
        <input type="hidden" autoComplete="username" value={email} readOnly />
        <PasswordField
          control={form.control}
          name="password"
          label="Senha"
          autoComplete="current-password"
        />
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Confirmando..."
        >
          Confirmar o e-mail
        </Button>
      </Form>
      <p className="text-center text-sm text-subtle">
        Esqueceu a senha?{' '}
        <Link to={ENTRY.signup} className={LINK}>
          Faça o cadastro de novo
        </Link>
      </p>
      <p className="border-t border-surface-border pt-3.5 text-center text-[13px] leading-normal text-muted-foreground">
        Não fez este cadastro? Feche esta página: nada é criado sem a senha.
      </p>
    </>
  );
}

function Confirmed({ session, trialEndsAt }: SignupConfirmed) {
  const clinic = session.clinics.find(
    ({ id }) => id === session.activeClinicId,
  );
  const lastDay = dayOf(
    clockTime(trialEndsAt, clinic?.timezone ?? PLATFORM_TIME_ZONE),
  );
  return (
    <>
      <EntryHeading
        icon="check"
        tone="success"
        title="E-mail confirmado"
        announce
      >
        {clinicArticle(clinic?.name ?? '') && 'A '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {clinic?.name}
        </strong>{' '}
        foi criada em teste grátis até {formatDate(lastDay)}, com tudo liberado.
        Agora, 7 perguntas rápidas para deixar a clínica pronta: tipo, dados,
        horários, serviços, equipe e o seu link de agendamento.
      </EntryHeading>
      <Link
        to={ENTRY.onboarding}
        replace
        className={buttonStyles({ size: 'xl' })}
      >
        Começar o passo a passo
        <Icon name="arrowRight" strokeWidth={2} />
      </Link>
    </>
  );
}

/**
 * A confirmação do cadastro: pelo código, na aba em que ele foi feito, ou pelo
 * link do e-mail. O token do link vem depois do `#`, que o navegador não manda a
 * nenhum servidor.
 */
export function ConfirmEmailPage() {
  const { status, destination, signedIn } = useSession();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const [done, setDone] = useState<SignupConfirmed | null>(null);
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  const ticket = readSignupTicket();

  const finish = (result: SignupConfirmed) => {
    forgetSignup();
    setDone(result);
    signedIn(result.session);
    // O link usado sai do endereço: o F5 já abre o sistema.
    void navigate(ENTRY.confirmEmail, { replace: true });
  };

  // Outra aba saiu ou trocou de conta: o aviso daqui não vale mais.
  if (done && status !== 'in') return <Navigate to={ENTRY.login} replace />;
  if (!done && !token) {
    if (status === 'in') return <Navigate to={destination} replace />;
    if (!ticket) return <Navigate to={ENTRY.signup} replace />;
  }

  return (
    <EntryPage title="Confirmar e-mail" width="md">
      {done ? (
        <Confirmed {...done} />
      ) : token ? (
        <ConfirmByLink key={token} token={token} onDone={finish} />
      ) : (
        <ConfirmByCode key={ticket} ticket={ticket ?? ''} onDone={finish} />
      )}
    </EntryPage>
  );
}

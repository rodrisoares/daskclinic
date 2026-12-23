import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { Turnstile } from '@/components/entry/turnstile';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { PasswordField, TextField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { email } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { rememberKeepSignedIn } from '@/lib/session/signed-in-mark';
import { authApi } from '@/lib/session/session-api';
import { turnstileSiteKey } from '@/lib/session/turnstile-key';
import { LoginLocked } from './login-locked';
import type { Lock } from './login-locked';

const schema = z.object({
  email: email(
    'Digite o seu e-mail.',
    'Confira o e-mail: falta o @ ou o domínio.',
  ),
  password: z.string().min(1, 'Digite a sua senha.'),
  rememberMe: z.boolean(),
});

/** O que uma tela de entrada passa para a outra. */
export interface EntryState {
  email?: string;
}

interface Failure {
  title: string;
  detail?: string;
  /** A senha foi bloqueada: só criando outra. */
  locked?: boolean;
}

interface Details {
  attemptsLeft?: number;
  captchaRequired?: boolean;
  retryInSeconds?: number;
  supportCode?: string;
}

const attemptsText = (left: number) =>
  `${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`} antes de a entrada ficar bloqueada por 30 minutos.`;

export function LoginPage() {
  const { status, destination, endedWhileOpen, opened, signedIn } =
    useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const given = (location.state as EntryState | null)?.email ?? '';
  const form = useZodForm(schema, {
    email: given,
    password: '',
    rememberMe: true,
  });
  const [failure, setFailure] = useState<Failure | null>(null);
  const [lock, setLock] = useState<Lock | null>(null);
  const [captcha, setCaptcha] = useState({
    required: false,
    round: 0,
    token: null as string | null,
    error: '',
  });
  const rememberMe = form.watch('rememberMe');

  if (status === 'in') return <Navigate to={destination} replace />;

  if (lock) {
    return (
      <EntryPage title="Entrada bloqueada" linkToSite>
        <LoginLocked
          lock={lock}
          onUnlock={() => {
            setLock(null);
            setFailure(null);
          }}
        />
      </EntryPage>
    );
  }

  const refuse = (error: unknown, typedEmail: string) => {
    const code = error instanceof ApiError ? error.code : '';
    const details = ((error instanceof ApiError && error.details) ??
      {}) as Details;
    form.resetField('password');

    if (code === 'LOGIN_LOCKED') {
      setLock({
        email: typedEmail,
        until: Date.now() + (details.retryInSeconds ?? 0) * 1000,
        supportCode: details.supportCode ?? '',
      });
      return;
    }
    if (code === 'TEMP_PASSWORD_EXPIRED') {
      void navigate(ENTRY.changePassword, {
        state: { expired: error instanceof ApiError ? error.details : null },
      });
      return;
    }
    // Cada prova vale uma vez: outra tentativa precisa de outra.
    setCaptcha((before) => ({
      required:
        before.required ||
        code === 'CAPTCHA_REQUIRED' ||
        details.captchaRequired === true,
      round: before.round + 1,
      token: null,
      error: code === 'CAPTCHA_REQUIRED' ? errorMessage(error) : '',
    }));
    setFailure(
      code === 'INVALID_CREDENTIALS'
        ? {
            title: errorMessage(error),
            detail:
              details.attemptsLeft === undefined
                ? undefined
                : attemptsText(details.attemptsLeft),
          }
        : code === 'CAPTCHA_REQUIRED' && turnstileSiteKey()
          ? null
          : { title: errorMessage(error), locked: code === 'PASSWORD_LOCKED' },
    );
    form.setFocus('password');
  };

  const showCaptcha = captcha.required && turnstileSiteKey() !== '';
  const ended = endedWhileOpen && !failure;

  return (
    <EntryPage title="Entrar" linkToSite>
      <EntryHeading title="Entrar">Que bom ver você de novo.</EntryHeading>
      {ended && <Notice>A sua sessão terminou. Entre de novo.</Notice>}
      {failure && (
        <Notice tone="error" className="rounded-xl px-3.5 py-3 text-sm">
          <strong className="font-semibold">{failure.title}</strong>
          {failure.detail && ` ${failure.detail}`}
          {failure.locked && (
            <Link
              to={ENTRY.forgotPassword}
              state={{ email: form.watch('email') } satisfies EntryState}
              className="mt-1 block font-medium text-inherit underline hover:no-underline"
            >
              Criar uma senha nova
            </Link>
          )}
        </Notice>
      )}
      <Form
        form={form}
        onSubmit={async (values) => {
          const typedEmail = values.email ?? '';
          if (showCaptcha && !captcha.token) {
            setCaptcha((before) => ({
              ...before,
              error: 'Marque a verificação para entrar.',
            }));
            return;
          }
          try {
            await opened();
            rememberKeepSignedIn(values.rememberMe);
            const answer = await authApi.login({
              email: typedEmail,
              password: values.password,
              rememberMe: values.rememberMe,
              ...(captcha.token && { captchaToken: captcha.token }),
            });
            if (answer.status === 'TWO_FACTOR') {
              void navigate(ENTRY.code, {
                state: { ticket: answer.ticket, email: typedEmail },
              });
            } else signedIn(answer.session);
          } catch (error) {
            refuse(error, typedEmail);
          }
        }}
      >
        <TextField
          control={form.control}
          name="email"
          label="E-mail"
          type="email"
          autoComplete="username"
        />
        <div className="flex flex-col">
          <PasswordField
            control={form.control}
            name="password"
            label="Senha"
            autoComplete="current-password"
          />
          <Link
            to={ENTRY.forgotPassword}
            state={{ email: form.watch('email') } satisfies EntryState}
            className="mt-2 self-end text-sm font-medium text-link underline hover:no-underline"
          >
            Esqueci a senha
          </Link>
        </div>
        <CheckboxField
          control={form.control}
          name="rememberMe"
          label="Manter conectado"
          hint={
            rememberMe
              ? 'A sessão fica aberta por 7 dias neste aparelho. Não marque num computador que outras pessoas usam.'
              : 'Sem marcar, a sessão termina quando o navegador fecha ou depois de 12 horas sem uso.'
          }
        />
        {showCaptcha && (
          <Turnstile
            key={captcha.round}
            error={captcha.error}
            onToken={(token) =>
              setCaptcha((before) => ({ ...before, token, error: '' }))
            }
          />
        )}
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Entrando..."
          className="mt-1"
        >
          Entrar
        </Button>
      </Form>
      <p className="text-center text-sm text-subtle">
        Ainda não tem conta?{' '}
        <Link
          to={ENTRY.signup}
          className="font-medium text-link underline hover:no-underline"
        >
          Teste grátis por 7 dias
        </Link>
      </p>
    </EntryPage>
  );
}

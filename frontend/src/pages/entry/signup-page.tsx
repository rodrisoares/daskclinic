import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import { PlanPriceBox } from '@/components/entry/plan-price-box';
import { SignupPromo } from '@/components/entry/signup-promo';
import { Turnstile } from '@/components/entry/turnstile';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { NumberStepperField } from '@/components/form/number-stepper-field';
import { PasswordRules } from '@/components/form/password-rules';
import { PasswordField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { LegalLink } from '@/components/legal/legal-link';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { useNow } from '@/hooks/use-now';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { formatDate, formatTime } from '@/lib/format/format';
import { PASSWORD_RULES, passwordProblem } from '@/lib/forms/new-password';
import { email, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY, SEATS_PARAM } from '@/lib/navigation/entry-paths';
import {
  clockTime,
  dayOf,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { MAX_SEATS } from '@/lib/plan/plan-prices';
import { useSession } from '@/lib/session/session';
import { signupApi } from '@/lib/session/session-api';
import { readSignupDraft, rememberSignup } from '@/lib/session/signup-memory';
import { turnstileSiteKey } from '@/lib/session/turnstile-key';
import { signupKey } from './signup-query';

const TRIAL_DAYS = 7;
const SEATS_MESSAGE = 'Digite quantas vagas, a partir de 1.';
/** De quanto em quanto tempo busca os preços de novo, depois de uma falha. */
const RETRY_MS = 10_000;
const DAY_MS = 24 * 60 * 60_000;

const schema = z.object({
  name: requiredText('Digite o seu nome.', 120),
  email: email(
    'Digite o seu e-mail.',
    'Confira o e-mail: falta o @ ou o domínio.',
  ),
  password: z.string().superRefine((password, context) => {
    const meetsRules = PASSWORD_RULES.every(({ test }) => test(password));
    const message = meetsRules
      ? passwordProblem(password)
      : 'A senha ainda não atende a todas as regras.';
    if (message) context.addIssue({ code: 'custom', message });
  }),
  clinicName: requiredText('Digite o nome da clínica.', 120),
  seats: z
    .string()
    .refine(
      (text) => Number(text) >= 1 && Number(text) <= MAX_SEATS,
      SEATS_MESSAGE,
    ),
  accepted: z
    .boolean()
    .refine(
      (accepted) => accepted,
      'Para criar a conta, aceite os Termos de uso, a Política de privacidade e o Contrato de tratamento de dados.',
    ),
});

/** As vagas escolhidas no site, se o endereço trouxer um número que vale. */
function readAskedSeats(params: URLSearchParams): string | null {
  const text = params.get(SEATS_PARAM) ?? '';
  const isValid = /^[1-9]\d*$/.test(text) && Number(text) <= MAX_SEATS;
  return isValid ? text : null;
}

/** O último dia do teste de quem começa agora: "15/12/2026". */
const trialLastDay = (now: number) =>
  formatDate(dayOf(clockTime(now + TRIAL_DAYS * DAY_MS, PLATFORM_TIME_ZONE)));

/** Com a hora em que o e-mail volta a receber códigos. */
function limited(error: unknown): string {
  const { retryInSeconds = 0 } = ((error instanceof ApiError &&
    error.details) ??
    {}) as { retryInSeconds?: number };
  const again = new Date(Date.now() + retryInSeconds * 1000);
  return `Este e-mail já recebeu vários códigos na última hora. Tente de novo a partir das ${formatTime(again)}.`;
}

function SignupForm() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { opened } = useSession();
  const now = useNow();
  const options = useQuery({
    queryKey: ['signup-options'],
    queryFn: () => signupApi.options(),
    refetchInterval: ({ state }) =>
      !state.data && state.errorUpdateCount > 0 && RETRY_MS,
  });
  // Uma falha aqui não vira aviso: ele só aparece depois do clique no botão.
  // A contagem, e não o `isError`, que volta atrás a cada nova busca.
  const showPrices = options.data ?? options.errorUpdateCount === 0;
  const [params] = useSearchParams();
  const [{ askedSeats, ...draft }] = useState(() => {
    const typed = readSignupDraft();
    const asked = readAskedSeats(params);
    return {
      ...typed,
      ...(asked && asked !== typed?.askedSeats && { seats: asked }),
      askedSeats: asked,
    };
  });
  const form = useZodForm(schema, {
    name: '',
    email: '',
    clinicName: '',
    seats: '1',
    ...draft,
    password: '',
    accepted: false,
  });
  const [captcha, setCaptcha] = useState({
    required: false,
    round: 0,
    token: null as string | null,
    error: '',
  });
  const seats = Number(form.watch('seats'));
  const showCaptcha =
    (captcha.required || options.data?.captchaRequired === true) &&
    turnstileSiteKey() !== '';

  const refuse = (error: unknown) => {
    const code = error instanceof ApiError ? error.code : '';
    // Cada prova vale uma vez: outra tentativa precisa de outra.
    setCaptcha((before) => ({
      required: before.required || code === 'CAPTCHA_REQUIRED',
      round: before.round + 1,
      token: null,
      error: code === 'CAPTCHA_REQUIRED' ? errorMessage(error) : '',
    }));
    if (code === 'CAPTCHA_REQUIRED' && turnstileSiteKey()) return;
    if (code === 'EMAIL_DISPOSABLE' || code === 'SIGNUP_EMAIL_LIMITED') {
      form.setError(
        'email',
        {
          type: 'api',
          message:
            code === 'EMAIL_DISPOSABLE' ? errorMessage(error) : limited(error),
        },
        { shouldFocus: true },
      );
      return;
    }
    if (code === 'LEGAL_VERSION_OUTDATED') {
      form.setValue('accepted', false);
      form.setError(
        'accepted',
        { type: 'api', message: errorMessage(error) },
        { shouldFocus: true },
      );
      void options.refetch();
      return;
    }
    setFormApiError(form, error);
  };

  return (
    <Form
      form={form}
      className="gap-3.5"
      onSubmit={async (values) => {
        if (showCaptcha && !captcha.token) {
          setCaptcha((before) => ({
            ...before,
            error: 'Marque a verificação para criar a conta.',
          }));
          return;
        }
        try {
          await opened();
          const { legalVersionIds } = await client.ensureQueryData({
            queryKey: ['signup-options'],
            queryFn: () => signupApi.options(),
          });
          const address = values.email ?? '';
          const pending = await signupApi.start({
            name: values.name,
            email: address,
            password: values.password,
            clinicName: values.clinicName,
            seats: Number(values.seats),
            acceptedVersionIds: legalVersionIds,
            ...(captcha.token && { captchaToken: captcha.token }),
          });
          rememberSignup(pending.ticket, {
            name: values.name,
            email: address,
            clinicName: values.clinicName,
            seats: values.seats,
            askedSeats,
          });
          client.setQueryData(signupKey(pending.ticket), pending);
          // Na volta, a conta dos cadastros da rede já é outra.
          void client.invalidateQueries({ queryKey: ['signup-options'] });
          void navigate(ENTRY.confirmEmail);
        } catch (error) {
          refuse(error);
        }
      }}
    >
      <TextField
        control={form.control}
        name="name"
        label="Seu nome"
        autoComplete="name"
        maxLength={120}
      />
      <TextField
        control={form.control}
        name="email"
        label="E-mail"
        type="email"
        autoComplete="username"
        hint="Você vai usar este e-mail para entrar. Enviamos um código para confirmar."
      />
      <PasswordField
        control={form.control}
        name="password"
        label="Senha"
        autoComplete="new-password"
        details={<PasswordRules password={form.watch('password')} boxed />}
      />
      <TextField
        control={form.control}
        name="clinicName"
        label="Nome da clínica"
        autoComplete="organization"
        maxLength={120}
        hint="Aparece para as pacientes no link público. Dá para mudar depois."
      />
      <NumberStepperField
        control={form.control}
        name="seats"
        label="Quantas vagas?"
        min={1}
        max={MAX_SEATS}
        unit={(value) => (value === 1 ? 'vaga' : 'vagas')}
        labels={{
          group: 'Quantidade de vagas',
          less: 'Uma vaga a menos',
          more: 'Uma vaga a mais',
        }}
        invalidMessage={SEATS_MESSAGE}
        hint="Ocupa vaga quem atende: os profissionais e você, se também atender. A recepção não conta. Mínimo de 1 vaga."
      />
      {showPrices && (
        <PlanPriceBox
          prices={options.data?.prices}
          seats={Math.max(1, seats)}
        />
      )}
      <CheckboxField
        control={form.control}
        name="accepted"
        label={
          <>
            Li e aceito os <LegalLink kind="TERMS_OF_USE" />, a{' '}
            <LegalLink kind="PRIVACY_POLICY" /> e o{' '}
            <LegalLink kind="DATA_PROCESSING_AGREEMENT" />.
          </>
        }
        hint="O contrato diz como a DaskClinic cuida, em nome da sua clínica, dos dados das pacientes, como pede a LGPD. Você aceita como titular."
      />
      {showCaptcha && (
        <Turnstile
          key={captcha.round}
          error={captcha.error}
          hint="A verificação aparece a partir do 3º cadastro feito da mesma rede em 1 hora."
          onToken={(token) =>
            setCaptcha((before) => ({ ...before, token, error: '' }))
          }
        />
      )}
      <Button
        type="submit"
        size="xl"
        loading={form.formState.isSubmitting}
        loadingText="Enviando o código..."
      >
        Criar conta e começar o teste
        <Icon name="arrowRight" strokeWidth={2} />
      </Button>
      <p className="flex items-start gap-2 text-[13px] leading-normal text-subtle">
        <Icon name="gift" size={16} strokeWidth={2} className="mt-px" />
        <span>
          O teste vai até{' '}
          <strong className="font-semibold text-foreground">
            {trialLastDay(now)}
          </strong>
          , com tudo liberado. Não pedimos cartão: a 1ª fatura vence no último
          dia do teste e, se não for paga, a clínica fica só para consulta.
        </span>
      </p>
    </Form>
  );
}

/** O cadastro de uma clínica, com o teste grátis de 7 dias. */
export function SignupPage() {
  const { status, destination } = useSession();
  useEffect(() => {
    document.title = 'Criar conta · DaskClinic';
  }, []);

  if (status === 'in') return <Navigate to={destination} replace />;

  return (
    <div className="flex min-h-svh flex-col bg-surface lg:flex-row lg:items-stretch">
      <SignupPromo />
      <div className="flex min-w-0 flex-1 flex-col lg:flex-[999_1_560px]">
        <header className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 px-5 py-4 text-sm text-nav-text md:px-8 md:py-5">
          Já tem conta?
          <Link
            to={ENTRY.login}
            className={buttonStyles({ variant: 'secondary', size: 'md' })}
          >
            Entrar
          </Link>
        </header>
        <main className="flex flex-1 justify-center px-5 pt-2 pb-8 md:px-8 md:pt-5">
          <div className="flex w-full max-w-[440px] flex-col gap-5 [--control-height:2.75rem]">
            <div className="flex flex-col gap-2">
              <h1 className="font-heading text-[26px] leading-[1.25] font-semibold">
                Crie a conta da sua clínica
              </h1>
              <p className="text-[15px] leading-[1.55] text-nav-text">
                Teste tudo por 7 dias, sem cartão. Depois, você paga pelas vagas
                que escolher.
              </p>
            </div>
            <SignupForm />
          </div>
        </main>
        <footer className="flex flex-wrap justify-center gap-x-5 gap-y-2 border-t border-surface-border px-5 pt-4 pb-[22px] text-[13px] text-muted-foreground md:px-8">
          <span>© 2026 DaskClinic</span>
          <LegalLink kind="TERMS_OF_USE" />
          <LegalLink kind="PRIVACY_POLICY" />
          <SoonLink>Central de ajuda</SoonLink>
        </footer>
      </div>
    </div>
  );
}

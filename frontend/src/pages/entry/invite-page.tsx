import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { CodeStep } from '@/components/entry/code-step';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { EntryPage } from '@/components/entry/entry-page';
import { LoginFailureNotice } from '@/components/entry/login-failure-notice';
import { Turnstile } from '@/components/entry/turnstile';
import { CheckboxField } from '@/components/form/choice-fields';
import { Field } from '@/components/form/field';
import { Form } from '@/components/form/form';
import { CONTROL } from '@/components/form/control-styles';
import { PasswordRules } from '@/components/form/password-rules';
import { PasswordField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { LegalLink } from '@/components/legal/legal-link';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { passwordProblem } from '@/lib/forms/new-password';
import { requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { PLATFORM_TIME_ZONE } from '@/lib/notifications/notification-times';
import { loginDetails, loginFailure } from '@/lib/session/login-refusal';
import type { LoginFailure } from '@/lib/session/login-refusal';
import {
  clinicArticle,
  initialsOf,
  inSentence,
  ofClinic,
  toWhom,
} from '@/lib/session/person';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { inviteApi } from '@/lib/session/session-api';
import type {
  ClinicRole,
  InvitePreview,
  LoginResponse,
} from '@/lib/session/session-api';
import { rememberKeepSignedIn } from '@/lib/session/signed-in-mark';
import { turnstileSiteKey } from '@/lib/session/turnstile-key';
import { dateText, ROLE_NAMES } from '@/lib/team/people';
import { LoginLocked } from './login-locked';
import type { Lock } from './login-locked';

const codeOf = (error: unknown) =>
  error instanceof ApiError ? error.code : '';

/** O convite mudou com a página aberta: a tela confere de novo. */
const STALE_CODES = new Set([
  'INVITE_EXPIRED',
  'EMAIL_HAS_ACCOUNT',
  'CLINIC_READ_ONLY',
]);

const isDead = (error: unknown) =>
  codeOf(error) === 'INVITE_INVALID' || codeOf(error) === 'VALIDATION_ERROR';

/** O que a pessoa vai ver, no papel do convite. */
const ROLE_INTRO: Record<ClinicRole, string> = {
  PROFESSIONAL:
    'Você entra como profissional: vê a sua agenda, os seus atendimentos e os seus números.',
  RECEPTION:
    'Você entra como parte da recepção: cuida da agenda, das pacientes e do caixa.',
  OWNER: 'Você entra como dono(a): vê e configura tudo.',
};

const LOGIN_IS_PERSONAL =
  'Os termos proíbem compartilhar o login: cada pessoa da equipe entra com a própria conta.';

/** Os documentos, aceitos juntos ao entrar. O Contrato é só de quem é titular. */
const accepted = (action: string, becomesHolder: boolean) =>
  z.boolean().refine(Boolean, {
    message: `Para ${action}, aceite os Termos de uso${becomesHolder ? ', a Política de privacidade e o Contrato de tratamento de dados' : ' e a Política de privacidade'}.`,
  });

const CONTRACT_HINT =
  'O contrato diz como a DaskClinic cuida, em nome da sua clínica, dos dados das pacientes, como pede a LGPD. Você aceita como titular.';

const TRIAL_STARTS =
  'O teste grátis de 7 dias, com todos os recursos, começa quando você aceitar.';

const createSchema = (becomesHolder: boolean) =>
  z.object({
    name: requiredText('Digite o seu nome.', 120),
    password: z.string().superRefine((value, context) => {
      const message = value ? passwordProblem(value) : 'Crie uma senha.';
      if (message) context.addIssue({ code: 'custom', message });
    }),
    accepted: accepted('criar a conta', becomesHolder),
  });

const accountSchema = (becomesHolder: boolean) =>
  z.object({
    password: z.string().min(1, 'Digite a senha da sua conta.'),
    accepted: accepted('aceitar o convite', becomesHolder),
  });

function DeadInvite() {
  return (
    <>
      <EntryHeading
        icon="clock"
        tone="warning"
        title="Este convite não vale mais"
      >
        Peça outro à clínica.
      </EntryHeading>
      <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
        Ir para a entrada
      </Link>
    </>
  );
}

/** Quem convidou, para qual clínica e até quando. */
function InviteBox({ invite }: { invite: InvitePreview }) {
  const { inviterName, clinicName, role, sentAt, expiresAt, isExpired } =
    invite;
  return (
    <div className="flex items-center gap-3.5 rounded-[14px] border border-info-soft-border bg-info-soft px-4 py-3.5">
      <UserAvatar
        initials={initialsOf(inviterName)}
        color="rosa"
        className="size-11 text-[15px]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-[15px] leading-[1.4] wrap-anywhere">
          <strong className="font-semibold">{inviterName}</strong> convidou você
          para {clinicArticle(clinicName)}
          <strong className="font-semibold">{clinicName}</strong>
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-subtle">
          <StatusTag tone="info">{ROLE_NAMES[role]}</StatusTag>
          <span>
            Enviado em {dateText(sentAt, PLATFORM_TIME_ZONE)} ·{' '}
            {isExpired ? 'venceu em' : 'vale até'}{' '}
            {dateText(expiresAt, PLATFORM_TIME_ZONE)}
          </span>
        </p>
      </div>
    </div>
  );
}

function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-heading text-[22px] leading-tight font-semibold">
        {title}
      </h1>
      <p className="text-sm leading-normal wrap-anywhere text-subtle">
        {children}
      </p>
    </div>
  );
}

const termsLabel = (becomesHolder: boolean) =>
  becomesHolder ? (
    <>
      Li e aceito os <LegalLink kind="TERMS_OF_USE" />, a{' '}
      <LegalLink kind="PRIVACY_POLICY" /> e o{' '}
      <LegalLink kind="DATA_PROCESSING_AGREEMENT" />.
    </>
  ) : (
    <>
      Li e aceito os <LegalLink kind="TERMS_OF_USE" /> e a{' '}
      <LegalLink kind="PRIVACY_POLICY" />.
    </>
  );

interface StepProps {
  token: string;
  invite: InvitePreview;
  /** O convite mudou por trás: confere de novo na API. */
  onStale: () => void;
  onDead: () => void;
  onAccepted: (answer: LoginResponse) => void;
  /** O "Não é para mim". */
  decline: ReactNode;
}

/** A clínica está em somente leitura: por enquanto, só dá para recusar. */
function LockedInvite() {
  return (
    <EntryHeading
      icon="lock"
      tone="warning"
      title="A clínica não está aceitando convites agora"
    >
      Fale com quem convidou você.
    </EntryHeading>
  );
}

function ExpiredInvite({
  token,
  invite: {
    clinicName,
    inviterName,
    email,
    expiresAt,
    hasRequestedNew,
    becomesHolder,
  },
  onStale,
  onDead,
}: Pick<StepProps, 'token' | 'invite' | 'onStale' | 'onDead'>) {
  const [asked, setAsked] = useState(hasRequestedNew);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const ask = async () => {
    setWorking(true);
    setFailure('');
    try {
      await inviteApi.requestNew(token);
      setAsked(true);
    } catch (error) {
      if (isDead(error)) onDead();
      else if (STALE_CODES.has(codeOf(error))) onStale();
      else setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };
  return (
    <>
      <EntryHeading icon="clock" tone="warning" title="Este convite venceu">
        O convite {ofClinic(clinicName)} valia até{' '}
        {dateText(expiresAt, PLATFORM_TIME_ZONE)}. Os convites valem 7 dias, por
        segurança.
      </EntryHeading>
      {asked ? (
        <div role="status">
          <Notice tone="success" className="text-sm">
            <strong className="font-semibold">Pedido enviado.</strong>{' '}
            {inviterName} recebe um aviso para reenviar o convite. O novo chega
            em <span className="wrap-anywhere">{email}</span> e vale mais 7
            dias.
          </Notice>
        </div>
      ) : (
        <>
          <EntryNote>
            Ao pedir, avisamos {inSentence(inviterName)}
            {becomesHolder ? '.' : ' no sino e por e-mail.'} O reenvio é feito
            com um clique.
          </EntryNote>
          {failure && <Notice tone="error">{failure}</Notice>}
          <Button size="xl" loading={working} onClick={() => void ask()}>
            Pedir um convite novo {toWhom(inviterName)}
          </Button>
        </>
      )}
    </>
  );
}

function CreateAccount({
  token,
  invite: { name, email, role, legalVersionIds, becomesHolder },
  onStale,
  onDead,
  onAccepted,
  decline,
}: StepProps) {
  const { opened } = useSession();
  const form = useZodForm(createSchema(becomesHolder), {
    name,
    password: '',
    accepted: false,
  });
  return (
    <>
      <Heading title="Crie a sua conta">
        {ROLE_INTRO[role]}
        {becomesHolder && ` ${TRIAL_STARTS}`}
      </Heading>
      <Form
        form={form}
        className="gap-4"
        onSubmit={async (values) => {
          try {
            await opened();
            const answer = await inviteApi.accept({
              token,
              name: values.name,
              password: values.password,
              acceptedVersionIds: legalVersionIds,
            });
            onAccepted(answer);
          } catch (error) {
            const code = codeOf(error);
            if (code === 'INVITE_INVALID') onDead();
            // Venceu com a página aberta, ou a conta nasceu em outra aba.
            else if (STALE_CODES.has(code)) onStale();
            else if (code === 'LEGAL_VERSION_OUTDATED') {
              form.setValue('accepted', false);
              form.setError(
                'accepted',
                { type: 'api', message: errorMessage(error) },
                { shouldFocus: true },
              );
              onStale();
            } else setFormApiError(form, error);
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
        <Field
          label="E-mail"
          hint="O convite foi enviado para este e-mail, que será o seu login."
        >
          {(attributes) => (
            <input
              {...attributes}
              type="email"
              value={email}
              readOnly
              autoComplete="username"
              className={`${CONTROL} bg-surface-raised text-label`}
            />
          )}
        </Field>
        <PasswordField
          control={form.control}
          name="password"
          label="Crie uma senha"
          autoComplete="new-password"
          details={<PasswordRules password={form.watch('password')} />}
        />
        <CheckboxField
          control={form.control}
          name="accepted"
          label={termsLabel(becomesHolder)}
          hint={`${LOGIN_IS_PERSONAL} ${becomesHolder ? CONTRACT_HINT : 'O contrato de tratamento de dados é aceito por quem é titular, em nome da clínica.'}`}
        />
        <Button
          type="submit"
          size="xl"
          className="mt-1"
          loading={form.formState.isSubmitting}
          loadingText="Criando a conta..."
        >
          Criar conta e entrar
          <Icon name="arrowRight" strokeWidth={2} />
        </Button>
      </Form>
      {decline}
    </>
  );
}

function UseAccount({
  token,
  invite: { clinicName, email, legalVersionIds, becomesHolder },
  onStale,
  onDead,
  onAccepted,
  onTicket,
  decline,
}: StepProps & { onTicket: (ticket: string) => void }) {
  const { opened } = useSession();
  const form = useZodForm(accountSchema(becomesHolder), {
    password: '',
    accepted: false,
  });
  const [failure, setFailure] = useState<LoginFailure | null>(null);
  const [lock, setLock] = useState<Lock | null>(null);
  const [captcha, setCaptcha] = useState({
    required: false,
    round: 0,
    token: null as string | null,
    error: '',
  });
  const showCaptcha = captcha.required && turnstileSiteKey() !== '';

  if (lock) {
    return (
      <LoginLocked
        lock={lock}
        onUnlock={() => {
          setLock(null);
          setFailure(null);
        }}
      />
    );
  }

  const refuse = (error: unknown) => {
    const code = codeOf(error);
    const details = loginDetails(error);
    if (code === 'INVITE_INVALID') return onDead();
    if (STALE_CODES.has(code)) return onStale();
    if (code === 'LEGAL_VERSION_OUTDATED') {
      form.setValue('accepted', false);
      form.setError(
        'accepted',
        { type: 'api', message: errorMessage(error) },
        { shouldFocus: true },
      );
      return onStale();
    }
    form.resetField('password');
    if (code === 'LOGIN_LOCKED') {
      return setLock({
        email,
        until: Date.now() + (details.retryInSeconds ?? 0) * 1000,
        supportCode: details.supportCode ?? '',
      });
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
      code === 'CAPTCHA_REQUIRED' && turnstileSiteKey()
        ? null
        : loginFailure(error),
    );
    form.setFocus('password');
  };

  return (
    <>
      <Heading title="Entre para aceitar o convite">
        Você já tem uma conta DaskClinic com{' '}
        <strong className="font-semibold text-foreground">{email}</strong>. Ao
        entrar, {clinicArticle(clinicName)}
        {clinicName} passa a fazer parte dela.
        {becomesHolder && ` ${TRIAL_STARTS}`}
      </Heading>
      {failure && <LoginFailureNotice failure={failure} email={email} />}
      <Form
        form={form}
        className="gap-4"
        onSubmit={async (values) => {
          if (showCaptcha && !captcha.token) {
            setCaptcha((before) => ({
              ...before,
              error: 'Marque a verificação para entrar.',
            }));
            return;
          }
          try {
            await opened();
            const answer = await inviteApi.acceptWithAccount({
              token,
              password: values.password,
              acceptedVersionIds: legalVersionIds,
              ...(captcha.token && { captchaToken: captcha.token }),
            });
            if (answer.status === 'TWO_FACTOR') onTicket(answer.ticket);
            else onAccepted(answer);
          } catch (error) {
            refuse(error);
          }
        }}
      >
        {/* O gerenciador de senhas precisa saber de quem é a senha. */}
        <input
          type="email"
          value={email}
          readOnly
          hidden
          autoComplete="username"
        />
        <div className="flex flex-col">
          <PasswordField
            control={form.control}
            name="password"
            label="Sua senha"
            autoComplete="current-password"
          />
          <Link
            to={ENTRY.forgotPassword}
            state={{ email }}
            className="mt-2 self-end text-sm font-medium text-link underline hover:no-underline"
          >
            Esqueci a senha
          </Link>
        </div>
        <CheckboxField
          control={form.control}
          name="accepted"
          label={termsLabel(becomesHolder)}
          hint={`O aceite fica registrado para ${clinicArticle(clinicName)}${clinicName}. ${LOGIN_IS_PERSONAL}${becomesHolder ? ` ${CONTRACT_HINT}` : ''}`}
        />
        {showCaptcha && (
          <Turnstile
            key={captcha.round}
            error={captcha.error}
            onToken={(next) =>
              setCaptcha((before) => ({ ...before, token: next, error: '' }))
            }
          />
        )}
        <EntryNote>
          Suas outras clínicas continuam como estão. Você troca entre elas pelo
          seletor no topo, sem sair.
        </EntryNote>
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Entrando..."
        >
          Entrar e aceitar o convite
          <Icon name="arrowRight" strokeWidth={2} />
        </Button>
      </Form>
      {decline}
    </>
  );
}

function Decline({
  token,
  onDeclined,
  onDead,
}: {
  token: string;
  onDeclined: () => void;
  onDead: () => void;
}) {
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const decline = async () => {
    if (working) return;
    setWorking(true);
    setFailure('');
    try {
      await inviteApi.decline(token);
      onDeclined();
    } catch (error) {
      if (isDead(error)) onDead();
      else setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        aria-disabled={working || undefined}
        onClick={() => void decline()}
        className="min-h-8 self-center text-sm font-medium text-link underline hover:no-underline"
      >
        Não é para mim: recusar o convite
      </button>
      {failure && (
        <div role="alert">
          <Notice tone="error">{failure}</Notice>
        </div>
      )}
    </div>
  );
}

function InviteWithToken({ token }: { token: string }) {
  const { signedIn, destination } = useSession();
  const [step, setStep] = useState<'answer' | 'dead' | 'declined' | 'done'>(
    'answer',
  );
  const [ticket, setTicket] = useState<string | null>(null);
  const preview = useQuery({
    queryKey: ['invite-preview', token],
    queryFn: () => inviteApi.preview(token),
    // Depois de uma resposta, o link já não vale: não perguntar de novo.
    enabled: step === 'answer',
    staleTime: Infinity,
    gcTime: 0,
  });
  const invite = preview.data;

  if (step === 'done') return <Navigate to={destination} replace />;
  if (step === 'declined') {
    return (
      <>
        <EntryHeading
          icon="check"
          tone="success"
          title="Convite recusado"
          announce
        >
          {invite?.inviterName} recebe um aviso.
        </EntryHeading>
        <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
          Ir para a entrada
        </Link>
      </>
    );
  }
  if (step === 'dead' || isDead(preview.error)) return <DeadInvite />;

  if (invite) {
    const onDead = () => setStep('dead');
    const onStale = () => void preview.refetch();
    const onAccepted = (answer: LoginResponse) => {
      if (answer.status !== 'SIGNED_IN') return;
      rememberKeepSignedIn(false);
      const clinic = activeClinicOf(answer.session);
      signedIn(
        answer.session,
        clinic?.onboardingStep ? ENTRY.onboarding : undefined,
      );
      setStep('done');
    };
    if (ticket) {
      return (
        <CodeStep
          onCode={async (code) => {
            try {
              onAccepted(
                await inviteApi.acceptWithCode({
                  token,
                  ticket,
                  code,
                  acceptedVersionIds: invite.legalVersionIds,
                }),
              );
            } catch (error) {
              if (codeOf(error) === 'INVITE_INVALID') return onDead();
              if (
                STALE_CODES.has(codeOf(error)) ||
                codeOf(error) === 'LEGAL_VERSION_OUTDATED'
              ) {
                setTicket(null);
                return onStale();
              }
              throw error;
            }
          }}
          back={
            <button
              type="button"
              onClick={() => setTicket(null)}
              className="text-sm text-link underline hover:no-underline"
            >
              Voltar para a senha
            </button>
          }
        />
      );
    }
    const props = {
      ...{ token, invite, onStale, onDead, onAccepted },
      decline: (
        <Decline
          token={token}
          onDeclined={() => setStep('declined')}
          onDead={onDead}
        />
      ),
    };
    return (
      <>
        <InviteBox invite={invite} />
        {invite.isClinicLocked ? (
          <>
            <LockedInvite />
            {props.decline}
          </>
        ) : invite.isExpired ? (
          <ExpiredInvite {...{ token, invite, onStale, onDead }} />
        ) : invite.hasAccount ? (
          <UseAccount {...props} onTicket={setTicket} />
        ) : (
          <CreateAccount {...props} />
        )}
      </>
    );
  }
  if (preview.isError) {
    return (
      <ErrorState
        description={errorMessage(preview.error)}
        retrying={preview.isFetching}
        onRetry={() => void preview.refetch()}
      />
    );
  }
  return (
    <div role="status" className="flex justify-center py-12 text-link">
      <Spinner className="size-6" />
      <span className="sr-only">Conferindo o convite...</span>
    </div>
  );
}

/** A tela do link do convite: criar a conta, entrar com a que já tem ou recusar. */
export function InvitePage() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  return (
    <EntryPage title="Convite" width="lg">
      {token ? <InviteWithToken key={token} token={token} /> : <DeadInvite />}
    </EntryPage>
  );
}

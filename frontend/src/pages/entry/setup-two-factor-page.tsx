import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { EntryPerson } from '@/components/entry/entry-person';
import { Icon } from '@/components/icon';
import { CodesLeaveGuard } from '@/components/two-factor/codes-leave-guard';
import { ReadQrCode } from '@/components/two-factor/read-qr-code';
import { RecoveryCodes } from '@/components/two-factor/recovery-codes';
import { SetupSteps } from '@/components/two-factor/setup-steps';
import type { SetupStep } from '@/components/two-factor/setup-steps';
import { TypeAppCode } from '@/components/two-factor/type-app-code';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { useSignOut } from '@/hooks/use-sign-out';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { momentText } from '@/lib/notifications/notification-times';
import { byClinic, joinNames, theClinic } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import type { SessionView, TwoFactorSetup } from '@/lib/session/session-api';
import { ROLE_IN_TEXT } from '@/lib/team/people';
import { requiringClinics } from '@/lib/team/two-factor-rules';
import { SetupPasswordForm } from './setup-password-form';

/** Por que o 2FA é obrigatório para a pessoa, no alto do cartão. */
function Reason({ session }: { session: SessionView }) {
  const now = useNow();
  const clinics = requiringClinics(session);
  if (session.user.platformRole || clinics.length === 0) {
    return (
      <EntryHeading
        icon="shieldCheck"
        title="Configure a verificação em duas etapas"
      >
        Ela é obrigatória para a equipe da DaskClinic.
      </EntryHeading>
    );
  }
  const names = joinNames(clinics.map(({ name }) => name));
  const [{ name, role, timezone, twoFactorRequiredSince: since }] = clinics;
  const only = clinics.length === 1;
  return (
    <EntryHeading
      icon="shieldCheck"
      required={`Exigido ${only ? byClinic(name) : `por ${names}`}`}
      title="A clínica exige o 2FA"
    >
      {only
        ? `Desde ${momentText(since ?? '', now, timezone)}, ${lowerFirst(theClinic(name))} pede a verificação em duas etapas para quem é ${ROLE_IN_TEXT[role]}.`
        : `${names} pedem a verificação em duas etapas.`}{' '}
      Configure agora para entrar: leva 2 minutos, com o celular na mão.
    </EntryHeading>
  );
}

/** "a Clínica Modelo", no meio da frase. O nome da clínica não muda. */
const lowerFirst = (text: string) => text.replace(/^A /, 'a ');

/** O que a pessoa precisa saber antes de sair, conforme quem exige. */
function Notes({ session }: { session: SessionView }) {
  const skip =
    'Não dá para pular esta etapa. Se precisar, saia: ela aparece de novo no próximo login.';
  if (session.user.platformRole) return <EntryNote>{skip}</EntryNote>;
  return (
    <EntryNote>
      <ul className="flex list-disc flex-col gap-1.5 pl-4 text-[13px]">
        <li>{skip}</li>
        <li>
          O 2FA é da sua conta: o login vai pedir o código em todas as clínicas
          em que você trabalha.
        </li>
        <li>
          Enquanto a clínica exigir, você não consegue desligar o 2FA em Meu
          perfil.
        </li>
        <li>
          Perdeu o celular e os códigos?{' '}
          {session.clinics.some(({ role }) => role === 'OWNER')
            ? 'Só o suporte desliga o 2FA de donos.'
            : 'Um dono ou uma dona da clínica desliga o seu 2FA em Usuários, e você configura de novo no próximo login.'}
        </li>
      </ul>
    </EntryNote>
  );
}

/** A verificação em duas etapas obrigatória: na plataforma ou pela clínica. */
export function SetupTwoFactorPage() {
  const { session, person, destination, reload } = useSession();
  const { signOut } = useSignOut();
  const notify = useNotify();
  const required = session?.pending === 'SETUP_TWO_FACTOR';
  const [step, setStep] = useState<SetupStep>('qr');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [finishing, setFinishing] = useState(false);
  /** A chave pedida com a senha, por quem abriu a página de novo. */
  const [confirmed, setConfirmed] = useState<TwoFactorSetup | null>(null);
  const needsPassword = session?.setupNeedsPassword ?? false;
  const setup = useQuery({
    queryKey: ['two-factor-setup'],
    // Cada pedido troca a chave: só um, até a pessoa sair da tela.
    queryFn: () => authApi.startTwoFactor(),
    enabled: required && !codes && !needsPassword,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Outra aba já terminou a configuração, ou os códigos se perderam na volta.
  const alreadyEnabled =
    setup.error instanceof ApiError &&
    setup.error.code === 'TWO_FACTOR_ALREADY_ENABLED';
  // Outra aba abriu a página de novo: agora a API pede a senha.
  const nowNeedsPassword =
    setup.error instanceof ApiError && setup.error.code === 'INVALID_PASSWORD';
  useEffect(() => {
    if (alreadyEnabled || nowNeedsPassword) void reload(true);
  }, [alreadyEnabled, nowNeedsPassword, reload]);
  const ready = confirmed ?? setup.data;

  // Com os códigos na tela, o 2FA já vale, mas a pessoa ainda precisa guardá-los.
  if (!session || !person || (!required && !codes)) {
    return <Navigate to={destination} replace />;
  }

  const finish = async () => {
    setFinishing(true);
    await reload(true);
    setFinishing(false);
    setCodes(null);
  };

  return (
    <EntryPage
      title="Configurar a verificação em duas etapas"
      width="lg"
      top={<EntryPerson person={person} />}
    >
      <Reason session={session} />
      <SetupSteps current={step} />
      {codes ? (
        <RecoveryCodes
          codes={codes}
          email={session.user.email}
          finishing={finishing}
          onFinish={() => void finish()}
        />
      ) : ready && step === 'code' ? (
        <TypeAppCode
          onBack={() => setStep('qr')}
          onEnabled={(next) => {
            setCodes(next);
            setStep('codes');
          }}
          onRestart={(message) => {
            notify.error(message);
            setStep('qr');
            // Com a senha pedida, ela volta a ser pedida para a chave nova.
            if (needsPassword) setConfirmed(null);
            else void setup.refetch();
          }}
          onAlreadyEnabled={() => reload(true)}
        />
      ) : ready ? (
        <ReadQrCode {...ready} onNext={() => setStep('code')} />
      ) : needsPassword ? (
        <SetupPasswordForm
          onConfirmed={setConfirmed}
          onAlreadyEnabled={() => reload(true)}
        />
      ) : setup.isError ? (
        <ErrorState
          description={errorMessage(setup.error)}
          retrying={setup.isFetching}
          onRetry={() => void setup.refetch()}
        />
      ) : (
        <div role="status" className="flex justify-center py-16 text-link">
          <Spinner className="size-6" />
          <span className="sr-only">Preparando o QR code...</span>
        </div>
      )}
      {codes ? (
        !finishing && <CodesLeaveGuard />
      ) : (
        <>
          <Notes session={session} />
          <button
            type="button"
            onClick={signOut}
            className="inline-flex items-center gap-1.5 self-center text-sm font-medium text-link underline hover:no-underline"
          >
            <Icon name="logout" size={16} strokeWidth={2} />
            Sair e configurar depois
          </button>
        </>
      )}
    </EntryPage>
  );
}

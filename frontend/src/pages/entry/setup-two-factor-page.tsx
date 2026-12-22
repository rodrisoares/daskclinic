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
import { useSignOut } from '@/hooks/use-sign-out';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';

/** A verificação em duas etapas obrigatória da equipe da plataforma. */
export function SetupTwoFactorPage() {
  const { session, person, destination, reload } = useSession();
  const { signOut } = useSignOut();
  const notify = useNotify();
  const required = session?.pending === 'SETUP_TWO_FACTOR';
  const [step, setStep] = useState<SetupStep>('qr');
  const [codes, setCodes] = useState<string[] | null>(null);
  const [finishing, setFinishing] = useState(false);
  const setup = useQuery({
    queryKey: ['two-factor-setup'],
    // Cada pedido troca a chave: só um, até a pessoa sair da tela.
    queryFn: () => authApi.startTwoFactor(),
    enabled: required && !codes,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Outra aba já terminou a configuração, ou os códigos se perderam na volta.
  const alreadyEnabled =
    setup.error instanceof ApiError &&
    setup.error.code === 'TWO_FACTOR_ALREADY_ENABLED';
  useEffect(() => {
    if (alreadyEnabled) void reload(true);
  }, [alreadyEnabled, reload]);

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
      <EntryHeading
        icon="shieldCheck"
        title="Configure a verificação em duas etapas"
      >
        Ela é obrigatória para a equipe da DaskClinic.
      </EntryHeading>
      <SetupSteps current={step} />
      {codes ? (
        <RecoveryCodes
          codes={codes}
          email={session.user.email}
          finishing={finishing}
          onFinish={() => void finish()}
        />
      ) : setup.data && step === 'code' ? (
        <TypeAppCode
          onBack={() => setStep('qr')}
          onEnabled={(next) => {
            setCodes(next);
            setStep('codes');
          }}
          onRestart={(message) => {
            notify.error(message);
            setStep('qr');
            void setup.refetch();
          }}
          onAlreadyEnabled={() => reload(true)}
        />
      ) : setup.data ? (
        <ReadQrCode {...setup.data} onNext={() => setStep('code')} />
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
          <EntryNote>
            Não dá para pular esta etapa. Se precisar, saia: ela aparece de novo
            no próximo login.
          </EntryNote>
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

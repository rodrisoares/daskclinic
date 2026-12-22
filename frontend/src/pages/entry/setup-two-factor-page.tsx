import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Navigate, useBeforeUnload, useBlocker } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { EntryPerson } from '@/components/entry/entry-person';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { Icon } from '@/components/icon';
import { RecoveryCodes } from '@/components/two-factor/recovery-codes';
import { SetupSteps } from '@/components/two-factor/setup-steps';
import type { SetupStep } from '@/components/two-factor/setup-steps';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { useNotify } from '@/hooks/use-notify';
import { useSignOut } from '@/hooks/use-sign-out';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { copyText } from '@/lib/copy-text';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import {
  APP_CODE_HINT,
  APP_CODE_INCOMPLETE,
} from '@/lib/session/two-factor-messages';

const codeSchema = z.object({
  code: z.string().length(6, APP_CODE_INCOMPLETE),
});

/** Etapa 1: o QR code e a chave para digitar. */
function ReadQrCode({
  secret,
  qrCodeDataUrl,
  onNext,
}: {
  secret: string;
  qrCodeDataUrl: string;
  onNext: () => void;
}) {
  const notify = useNotify();
  return (
    <div className="flex flex-col items-center gap-3.5">
      <img
        src={qrCodeDataUrl}
        alt="QR code para ler no aplicativo"
        width={184}
        height={184}
        className="rounded-xl border border-surface-border bg-white p-2"
      />
      <p className="text-center text-sm leading-normal text-nav-text">
        Use o Google Authenticator, o Microsoft Authenticator, o 1Password ou
        outro aplicativo de códigos.
      </p>
      <div className="flex flex-col items-center gap-2">
        <span className="text-[13px] text-subtle">
          Não consegue ler? Digite esta chave no aplicativo:
        </span>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <code className="rounded-md bg-tag-neutral-bg px-3 py-2 text-center text-[15px] font-semibold tracking-[.08em] text-foreground">
            {secret}
          </code>
          <Button
            variant="secondary"
            size="md"
            className="px-3"
            onClick={() =>
              void copyText(secret.replaceAll(' ', '')).then((copied) =>
                copied
                  ? notify.success('Chave copiada.')
                  : notify.error(
                      'Não foi possível copiar. Selecione a chave e copie.',
                    ),
              )
            }
          >
            <Icon name="copy" size={16} />
            Copiar a chave
          </Button>
        </div>
      </div>
      <Button size="xl" onClick={onNext}>
        Já li o QR code
        <Icon name="arrowRight" strokeWidth={2} />
      </Button>
    </div>
  );
}

/** Etapa 2: o primeiro código prova que o aplicativo guardou a chave. */
function TypeCode({
  onBack,
  onEnabled,
  onRestart,
}: {
  onBack: () => void;
  onEnabled: (codes: string[]) => void;
  onRestart: (message: string) => void;
}) {
  const { reload } = useSession();
  const form = useZodForm(codeSchema, { code: '' });
  return (
    <Form
      form={form}
      onSubmit={async ({ code }) => {
        try {
          onEnabled((await authApi.enableTwoFactor(code)).recoveryCodes);
        } catch (error) {
          const reason = error instanceof ApiError ? error.code : '';
          if (reason === 'TWO_FACTOR_SETUP_MISSING') {
            onRestart(errorMessage(error));
            return;
          }
          if (reason === 'TWO_FACTOR_ALREADY_ENABLED') {
            await reload(true);
            return;
          }
          form.setError(
            'code',
            {
              type: 'api',
              message:
                reason === 'TWO_FACTOR_CODE_INVALID'
                  ? 'Código incorreto. Digite o código que o app mostra agora; ele muda a cada 30 segundos.'
                  : errorMessage(error),
            },
            { shouldFocus: true },
          );
        }
      }}
    >
      <CodeField
        control={form.control}
        name="code"
        kind="app"
        label="Código de 6 números do app"
        hint={APP_CODE_HINT}
      />
      <div className="flex gap-2.5">
        <Button
          variant="secondary"
          size="xl"
          className="w-auto"
          onClick={onBack}
        >
          <Icon name="arrowLeft" strokeWidth={2} />
          Voltar
        </Button>
        <Button
          type="submit"
          size="xl"
          className="w-auto flex-1"
          loading={form.formState.isSubmitting}
          loadingText="Verificando..."
        >
          Verificar o código
        </Button>
      </div>
    </Form>
  );
}

/** Pergunta antes de perder os códigos, que só aparecem uma vez. */
function LeaveGuard() {
  const blocker = useBlocker(true);
  useBeforeUnload((event) => event.preventDefault());
  return (
    <ConfirmDialog
      title="Sair sem guardar os códigos?"
      description="Os 10 códigos de recuperação não aparecem de novo."
      confirmLabel="Sair mesmo assim"
      cancelLabel="Voltar aos códigos"
      danger
      open={blocker.state === 'blocked'}
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  );
}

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
    queryFn: authApi.startTwoFactor,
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
        <TypeCode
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
        !finishing && <LeaveGuard />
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

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryPage } from '@/components/entry/entry-page';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';

const isDead = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'EMAIL_LINK_INVALID' || error.code === 'VALIDATION_ERROR');

function DeadLink() {
  return (
    <>
      <EntryHeading icon="clock" tone="warning" title="Este link não vale mais">
        Peça outro ao suporte.
      </EntryHeading>
      <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
        Ir para a entrada
      </Link>
    </>
  );
}

function ConfirmWithToken({ token }: { token: string }) {
  const { reload } = useSession();
  const [step, setStep] = useState<'confirm' | 'done' | 'dead'>('confirm');
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const preview = useQuery({
    queryKey: ['new-email-preview', token],
    queryFn: () => authApi.previewEmailConfirm(token),
    // Depois de confirmar, o link já não vale: não perguntar de novo.
    enabled: step === 'confirm' && !working,
    staleTime: Infinity,
    gcTime: 0,
  });

  if (step === 'done') {
    return (
      <>
        <EntryHeading
          icon="check"
          tone="success"
          title="E-mail confirmado"
          announce
        >
          Entre com ele e a sua senha. Se não lembra a senha, crie outra em
          Esqueci a senha.
        </EntryHeading>
        <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
          Entrar
        </Link>
        <Link
          to={ENTRY.forgotPassword}
          state={{ email: preview.data?.newEmail }}
          className="self-center text-sm text-link underline hover:no-underline"
        >
          Esqueci a senha
        </Link>
      </>
    );
  }
  if (step === 'dead' || isDead(preview.error)) return <DeadLink />;
  if (preview.data) {
    const confirm = async () => {
      setWorking(true);
      setFailure('');
      try {
        await authApi.confirmNewEmail(token);
        setStep('done');
        // A sessão deste navegador pode ser desta conta, ou de outra pessoa.
        void reload();
      } catch (error) {
        if (isDead(error)) setStep('dead');
        else setFailure(errorMessage(error));
      } finally {
        setWorking(false);
      }
    };
    return (
      <>
        <EntryHeading icon="mail" title="Confirmar o e-mail novo">
          A sua conta da DaskClinic vai passar a entrar com{' '}
          <strong className="font-semibold wrap-anywhere text-foreground">
            {preview.data.newEmail}
          </strong>
          .
        </EntryHeading>
        {failure && <Notice tone="error">{failure}</Notice>}
        <Button size="xl" loading={working} onClick={() => void confirm()}>
          Confirmar
        </Button>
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
      <span className="sr-only">Conferindo o link...</span>
    </div>
  );
}

/**
 * A tela do link que o suporte manda ao e-mail novo. Abrir não muda nada: só o
 * botão confirma.
 */
export function ConfirmNewEmailPage() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  return (
    <EntryPage title="Confirmar o e-mail novo" width="md">
      {token ? <ConfirmWithToken key={token} token={token} /> : <DeadLink />}
    </EntryPage>
  );
}

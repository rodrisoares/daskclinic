import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { Form } from '@/components/form/form';
import { NewPasswordFields } from '@/components/form/password-rules';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { checkConfirmation, newPasswordFields } from '@/lib/forms/new-password';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';

const schema = z.object(newPasswordFields).superRefine(checkConfirmation);

const isDead = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'RESET_LINK_INVALID' || error.code === 'VALIDATION_ERROR');

function DeadLink() {
  return (
    <>
      <EntryHeading icon="clock" tone="warning" title="Este link não vale mais">
        O link para criar uma senha nova vale 1 hora e funciona uma vez só: este
        venceu ou já foi usado. Peça outro: ele chega em instantes.
      </EntryHeading>
      <Link to={ENTRY.forgotPassword} className={buttonStyles({ size: 'xl' })}>
        Pedir um link novo
      </Link>
      <Link
        to={ENTRY.login}
        className="self-center text-sm text-link underline hover:no-underline"
      >
        Voltar para entrar
      </Link>
    </>
  );
}

interface CreatePasswordProps {
  token: string;
  email: string;
  onDone: () => void;
  onDead: () => void;
}

function CreatePassword({ token, email, onDone, onDead }: CreatePasswordProps) {
  const { forget } = useSession();
  const form = useZodForm(schema, { newPassword: '', confirmation: '' });
  return (
    <>
      <EntryHeading icon="key" title="Crie uma senha nova">
        Para a conta{' '}
        <strong className="font-semibold wrap-anywhere text-foreground">
          {email}
        </strong>
        .
      </EntryHeading>
      <Form
        form={form}
        onSubmit={async ({ newPassword }) => {
          try {
            await authApi.resetPassword(token, newPassword);
            onDone();
            // A API encerrou as sessões da conta, talvez a deste navegador.
            forget();
          } catch (error) {
            if (isDead(error)) onDead();
            else setFormApiError(form, error);
          }
        }}
      >
        <input type="hidden" autoComplete="username" value={email} readOnly />
        <NewPasswordFields control={form.control} />
        <Notice className="mt-1 rounded-xl px-3.5 py-3 text-sm">
          Ao salvar, todas as sessões abertas são encerradas, em todos os
          aparelhos, e enviamos um aviso de segurança para o seu e-mail.
        </Notice>
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Salvando..."
          className="mt-1"
        >
          Salvar a senha nova
        </Button>
      </Form>
    </>
  );
}

function ResetWithToken({ token }: { token: string }) {
  const [step, setStep] = useState<'create' | 'done' | 'dead'>('create');
  const preview = useQuery({
    queryKey: ['reset-preview', token],
    queryFn: () => authApi.previewReset(token),
    enabled: step === 'create',
    staleTime: Infinity,
    gcTime: 0,
  });

  if (step === 'done') {
    return (
      <>
        <EntryHeading
          icon="check"
          tone="success"
          title="Senha alterada"
          announce
        >
          Pronto. Todas as sessões abertas foram encerradas, em todos os
          aparelhos. Entre com a senha nova.
        </EntryHeading>
        <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
          Entrar
        </Link>
      </>
    );
  }
  if (step === 'dead' || isDead(preview.error)) return <DeadLink />;
  if (preview.data) {
    return (
      <CreatePassword
        token={token}
        email={preview.data.email}
        onDone={() => setStep('done')}
        onDead={() => setStep('dead')}
      />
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
 * A tela do link do e-mail. O token vem depois do `#`, que o navegador não
 * manda a nenhum servidor.
 */
export function ResetPasswordPage() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  return (
    <EntryPage title="Criar uma senha nova" width="md">
      {token ? <ResetWithToken key={token} token={token} /> : <DeadLink />}
    </EntryPage>
  );
}

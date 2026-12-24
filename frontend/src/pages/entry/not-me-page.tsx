import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { formatDateTime } from '@/lib/format/format';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { deviceText } from '@/lib/session/device-text';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import type { AccessPreview } from '@/lib/session/session-api';

const isDead = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === 'NOT_ME_LINK_INVALID' || error.code === 'VALIDATION_ERROR');

function DeadLink() {
  return (
    <>
      <EntryHeading icon="clock" tone="warning" title="Este link não vale mais">
        Este link venceu ou já foi usado.
      </EntryHeading>
      <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
        Voltar para entrar
      </Link>
    </>
  );
}

function AccessDetails({ access }: { access: AccessPreview }) {
  const isRequest = access.kind === 'email-request';
  const rows = [
    ['Quem pediu', access.requestedBy?.name],
    ['Clínica', access.requestedBy?.clinicName],
    [isRequest ? 'E-mail atual' : 'E-mail antigo', access.oldEmail],
    ['E-mail novo', access.newEmail],
    ['Aparelho', isRequest ? null : deviceText(access)],
    ['Endereço (IP)', access.ip],
    ['Quando', formatDateTime(new Date(access.createdAt))],
  ].filter(([, value]) => value);
  return (
    <dl className="flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-4 py-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="flex-none text-subtle">{label}</dt>
          <dd className="min-w-0 text-right font-medium wrap-anywhere">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** O que cada tipo de link desfaz. */
const TEXTS: Record<
  AccessPreview['kind'],
  { title: string; text: (access: AccessPreview) => string; confirm: string }
> = {
  device: {
    title: 'Não reconhece este acesso?',
    text: () =>
      'Ao confirmar, encerramos todas as sessões da sua conta, inclusive as suas, e bloqueamos a senha atual. Em seguida, você cria uma senha nova.',
    confirm: 'Não fui eu, encerrar tudo',
  },
  email: {
    title: 'Não reconhece esta troca de e-mail?',
    text: () =>
      'Ao confirmar, o e-mail de acesso volta a ser o antigo, encerramos todas as sessões da sua conta, inclusive as suas, e bloqueamos a senha atual. Em seguida, você cria uma senha nova.',
    confirm: 'Não fui eu, desfazer e encerrar tudo',
  },
  'email-request': {
    title: 'Não reconhece esta troca de e-mail?',
    text: ({ requestedBy }) =>
      requestedBy && !requestedBy.clinicName
        ? // Pedido do suporte da DaskClinic, e não de uma clínica.
          'Ao confirmar, a troca é cancelada. A sua senha e as suas sessões continuam como estão.'
        : `Ao confirmar, a troca é cancelada, e ${requestedBy?.name ?? 'quem pediu'} recebe um aviso. A sua senha e as suas sessões continuam como estão.`,
    confirm: 'Não fui eu, cancelar a troca',
  },
};

function NotMeWithToken({ token }: { token: string }) {
  const { forget } = useSession();
  const navigate = useNavigate();
  const [dead, setDead] = useState(false);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const [canceled, setCanceled] = useState(false);
  const preview = useQuery({
    queryKey: ['not-me-preview', token],
    queryFn: () => authApi.previewNotMe(token),
    // Depois de confirmar, o link já não vale: não perguntar de novo.
    enabled: !working,
    staleTime: Infinity,
    gcTime: 0,
  });

  if (canceled) {
    return (
      <>
        <EntryHeading
          icon="check"
          tone="success"
          title="Troca cancelada"
          announce
        >
          O seu e-mail de acesso continua o mesmo.
        </EntryHeading>
        <Link to={ENTRY.login} className={buttonStyles({ size: 'xl' })}>
          Voltar para entrar
        </Link>
      </>
    );
  }
  if (dead || isDead(preview.error)) return <DeadLink />;
  if (preview.data) {
    const { title, text, confirm: label } = TEXTS[preview.data.kind];
    const confirm = async () => {
      setWorking(true);
      setFailure('');
      try {
        const { resetToken } = await authApi.confirmNotMe(token);
        // Só o pedido da troca foi desfeito: a senha e as sessões ficam.
        if (!resetToken) {
          setCanceled(true);
          return;
        }
        void navigate(`${ENTRY.resetPassword}#token=${resetToken}`, {
          replace: true,
        });
        // A API encerrou as sessões da conta, talvez a deste navegador.
        forget();
      } catch (error) {
        setWorking(false);
        if (isDead(error)) setDead(true);
        else setFailure(errorMessage(error));
      }
    };
    return (
      <>
        <EntryHeading icon="shield" tone="warning" title={title}>
          {text(preview.data)}
        </EntryHeading>
        <AccessDetails access={preview.data} />
        {failure && <Notice tone="error">{failure}</Notice>}
        <Button
          variant="danger"
          size="xl"
          loading={working}
          onClick={() => void confirm()}
        >
          {label}
        </Button>
        <Link
          to={ENTRY.login}
          className={buttonStyles({ variant: 'secondary', size: 'xl' })}
        >
          Fui eu, voltar para entrar
        </Link>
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
 * A tela do link "Não fui eu", dos e-mails de aparelho novo e de troca do
 * e-mail de acesso. Abrir não muda nada: um antivírus também abre os links. Só
 * o botão age.
 */
export function NotMePage() {
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') ?? '';
  return (
    <EntryPage title="Não fui eu" width="md">
      {token ? <NotMeWithToken key={token} token={token} /> : <DeadLink />}
    </EntryPage>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel } from '@/components/ui/skeleton';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { clinicPath } from '@/lib/platform/paths';
import { useSession } from '@/lib/session/session';
import type { SupportEnded } from '@/lib/session/session-api';
import { supportApi } from '@/lib/support/support-api';

function reasonText({ because, viewedAsName }: SupportEnded): string {
  switch (because) {
    case 'EXPIRED':
      return 'O acesso de suporte terminou: o tempo acabou.';
    case 'MEMBER_GONE':
      return `O acesso de suporte terminou: ${viewedAsName} não está mais ativo(a) nesta clínica.`;
    case 'REPLACED':
      return 'O acesso de suporte terminou: você abriu outro em outro aparelho.';
    default:
      return 'O acesso de suporte terminou.';
  }
}

/**
 * O acesso acabou sem um clique aqui. Conta à API que a tela já sabe, e volta à
 * página da clínica no painel, com o motivo.
 */
export function SupportOver() {
  const { session, signedIn } = useSession();
  const notify = useNotify();
  const [error, setError] = useState<unknown>(null);
  const [trying, setTrying] = useState(false);
  const ended = session?.supportEnded;

  const leave = useCallback(async () => {
    if (!ended) return;
    setTrying(true);
    try {
      const next = await supportApi.end();
      signedIn(next, clinicPath(ended.clinicId));
      notify.info(reasonText(ended));
    } catch (reason) {
      if (!isSessionOver(reason)) setError(reason);
    } finally {
      setTrying(false);
    }
  }, [ended, signedIn, notify]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void leave();
  }, [leave]);

  return (
    <main className="flex min-h-svh items-center justify-center bg-surface-root p-4">
      {error ? (
        <div className="w-full max-w-lg rounded-2xl border border-surface-border bg-surface">
          <ErrorState
            title="O acesso de suporte terminou"
            description={errorMessage(error)}
            retrying={trying}
            onRetry={() => void leave()}
          />
        </div>
      ) : (
        <LoadingLabel />
      )}
    </main>
  );
}

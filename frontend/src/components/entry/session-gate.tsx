import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { ErrorState } from '@/components/ui/screen-state';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { hasSignedInMark } from '@/lib/session/signed-in-mark';

/** As telas de quem ainda não entrou. */
const OPEN_PATHS: ReadonlySet<string> = new Set([
  '/',
  ENTRY.login,
  ENTRY.signup,
  ENTRY.confirmEmail,
]);

/**
 * Espera a API dizer quem está no sistema, ao abrir a página. Se ninguém estava
 * conectado neste navegador, o login e o cadastro aparecem sem esperar. Para quem estava, a
 * falta de resposta mostra o erro com nova tentativa: mandar para o login
 * pareceria que a sessão acabou.
 */
export function SessionGate() {
  const { status, reload } = useSession();
  const { pathname } = useLocation();
  const [retrying, setRetrying] = useState(false);
  const showsNow = OPEN_PATHS.has(pathname) && !hasSignedInMark();

  if (status === 'loading' && !showsNow) {
    return (
      <div role="status" className="min-h-svh bg-surface-root">
        <span className="sr-only">Carregando...</span>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <main className="flex min-h-svh items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface">
          <ErrorState
            retrying={retrying}
            onRetry={() => {
              setRetrying(true);
              void reload().finally(() => setRetrying(false));
            }}
          />
        </div>
      </main>
    );
  }
  return <Outlet />;
}

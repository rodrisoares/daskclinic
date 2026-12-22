import { useState } from 'react';
import { Outlet } from 'react-router';
import { ErrorState } from '@/components/ui/screen-state';
import { useSession } from '@/lib/session/session';

/**
 * Espera a API dizer quem está no sistema, ao abrir a página. Sem resposta, uma
 * tela de erro com nova tentativa: mandar para o login pareceria que a sessão
 * acabou.
 */
export function SessionGate() {
  const { status, reload } = useSession();
  const [retrying, setRetrying] = useState(false);

  if (status === 'loading') {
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

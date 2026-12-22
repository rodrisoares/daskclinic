import { CSPProvider } from '@base-ui/react/csp-provider';
import type { ReactNode } from 'react';
import { SessionProvider } from '@/lib/session/session-provider';
import type { SessionView } from '@/lib/session/session-api';
import { QueryProvider } from '@/lib/api/query-provider';
import { ToastProvider } from '@/components/ui/toaster';
import { ThemeProvider } from '@/lib/theme/theme-provider';

interface AppProps {
  /** Só nos testes: a sessão já lida, ou `null` para ninguém. */
  initialSession?: SessionView | null;
  /** O roteador, com as telas. */
  children: ReactNode;
}

/** O que envolve todas as telas. */
export function App({ initialSession, children }: AppProps) {
  return (
    // A CSP bloqueia o <style> que alguns componentes do Base UI embutem.
    <CSPProvider disableStyleElements>
      <ThemeProvider>
        <SessionProvider initialSession={initialSession}>
          <QueryProvider>
            <ToastProvider>{children}</ToastProvider>
          </QueryProvider>
        </SessionProvider>
      </ThemeProvider>
    </CSPProvider>
  );
}

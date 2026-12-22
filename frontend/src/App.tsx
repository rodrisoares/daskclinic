import { CSPProvider } from '@base-ui/react/csp-provider';
import type { ReactNode } from 'react';
import { SessionProvider } from '@/lib/session/session-provider';
import type { Person } from '@/lib/session/session';
import { QueryProvider } from '@/lib/api/query-provider';
import { ToastProvider } from '@/components/ui/toaster';
import { ThemeProvider } from '@/lib/theme/theme-provider';

interface AppProps {
  /** As pessoas fictícias. Vazia fora do desenvolvimento. */
  demoPeople: Person[];
  /** O roteador, com as telas. */
  children: ReactNode;
}

/** O que envolve todas as telas. */
export function App({ demoPeople, children }: AppProps) {
  return (
    // A CSP bloqueia o <style> que alguns componentes do Base UI embutem.
    <CSPProvider disableStyleElements>
      <ThemeProvider>
        <SessionProvider demoPeople={demoPeople}>
          <QueryProvider>
            <ToastProvider>{children}</ToastProvider>
          </QueryProvider>
        </SessionProvider>
      </ThemeProvider>
    </CSPProvider>
  );
}

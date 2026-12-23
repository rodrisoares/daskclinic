import { lazy, Suspense, useLayoutEffect } from 'react';
import { LoadingLabel } from '@/components/ui/skeleton';
import { useTheme } from '@/lib/theme/theme-context';

// À parte, para não pesar em quem abre só o sistema.
const SitePage = lazy(() => import('./site-page'));

/** O site de vendas, sempre no tema claro. */
export function SiteRoute() {
  const { holdLight } = useTheme();
  useLayoutEffect(holdLight, [holdLight]);

  return (
    <Suspense
      fallback={
        <div className="min-h-svh bg-surface">
          <LoadingLabel />
        </div>
      }
    >
      <SitePage />
    </Suspense>
  );
}

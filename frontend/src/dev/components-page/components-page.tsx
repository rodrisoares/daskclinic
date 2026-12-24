import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { useTheme } from '@/lib/theme/theme-context';
import { CATALOG } from './catalog';

const CANVAS_URL = 'https://claude.ai/artifact/GBdRgLHnXcXFyfiuBbEA6t';

/**
 * Todas as peças comuns numa página só, para comparar com as telas do canvas.
 * Só existe em desenvolvimento: quem a carrega é o `main.tsx`.
 */
export function ComponentsPage() {
  const { theme } = useTheme();
  const { hash, key } = useLocation();

  useEffect(() => {
    document.title = 'Componentes · DaskClinic';
  }, []);

  // A `key` muda a cada toque no índice, até no item em que a pessoa já está.
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, key]);

  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-30 flex h-[60px] items-center gap-3 border-b border-surface-border bg-surface-nav px-4 md:px-6">
        <h1 className="min-w-0 flex-1 truncate font-heading text-lg font-semibold">
          Componentes
        </h1>
        <Link
          to="/"
          className="flex min-h-11 items-center text-sm font-medium text-link hover:underline"
        >
          Voltar ao sistema
        </Link>
        <ThemeToggle className="flex size-10 flex-none items-center justify-center rounded-full border border-control-border bg-control" />
      </header>
      <div className="mx-auto flex max-w-[1440px] flex-col gap-6 p-4 md:p-6 lg:flex-row">
        <nav
          aria-label="Peças"
          className="flex-none lg:sticky lg:top-[84px] lg:max-h-[calc(100svh-108px)] lg:w-[220px] lg:self-start lg:overflow-y-auto"
        >
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {CATALOG.map(({ id, title }) => (
              <li key={id}>
                <Link
                  to={{ hash: id }}
                  aria-current={hash === `#${id}` ? 'location' : undefined}
                  className="flex min-h-11 items-center rounded-md px-3 text-sm text-nav-text -outline-offset-2 hover:bg-nav-hover aria-[current]:bg-surface-active aria-[current]:font-medium aria-[current]:text-nav-active-text lg:min-h-10"
                >
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <main className="flex min-w-0 flex-1 flex-col gap-10">
          <p className="text-sm text-subtle">
            Só em desenvolvimento. Cada seção diz com quais telas do{' '}
            <a
              href={CANVAS_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-link underline"
            >
              canvas
            </a>{' '}
            comparar, no tema que está na tela.
          </p>
          {CATALOG.map(({ id, title, light, dark, Component }) => (
            <section
              key={id}
              id={id}
              aria-labelledby={`${id}-title`}
              className="flex scroll-mt-[76px] flex-col gap-3.5"
            >
              <div className="flex flex-col gap-1">
                <h2
                  id={`${id}-title`}
                  className="font-heading text-xl font-semibold"
                >
                  {title}
                </h2>
                <p className="text-[13px] wrap-anywhere text-muted-foreground">
                  {light.length > 0
                    ? `Comparar com: ${(theme === 'dark' && dark.length > 0 ? dark : light).join(', ')}`
                    : 'Sem tela para comparar no canvas.'}
                </p>
              </div>
              <Component />
            </section>
          ))}
        </main>
      </div>
    </div>
  );
}

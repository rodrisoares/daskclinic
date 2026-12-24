import { Link } from 'react-router';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useCurrentPage } from '@/lib/navigation/use-current-page';

/**
 * O lugar de cada tela que ainda não existe. Um endereço fora do menu da pessoa
 * mostra "Página não encontrada", e também o de dentro de uma tela que existe,
 * com o `missing`.
 */
export function PlaceholderPage({ missing = false }: { missing?: boolean }) {
  // No celular, o título já está no topo.
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { menu, current: page } = useCurrentPage();
  const current = missing ? undefined : page;

  return (
    <>
      {isDesktop && (
        <h1 className="mb-4 font-heading text-2xl font-semibold">
          {current?.label ?? 'Página não encontrada'}
        </h1>
      )}
      <div className="flex flex-col items-center gap-3 rounded-xl border border-surface-border bg-surface px-6 py-12 text-center">
        {current ? (
          <p className="text-sm text-subtle">Esta tela está em construção.</p>
        ) : (
          <>
            <p className="text-sm text-subtle">
              O endereço não existe ou não faz parte do seu menu.
            </p>
            <Link
              to={menu.home}
              className="text-sm font-medium text-link hover:underline"
            >
              Voltar ao início
            </Link>
          </>
        )}
      </div>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Outlet } from 'react-router';
import {
  DESKTOP_QUERY,
  useMediaQuery,
  WIDE_QUERY,
} from '@/hooks/use-media-query';
import { useScreenTop } from '@/hooks/use-screen-top';
import { useFollowAccountTheme } from '@/lib/account/use-account-theme';
import { useCurrentPage } from '@/lib/navigation/use-current-page';
import { useLiveNotifications } from '@/lib/notifications/use-live-notifications';
import { usePerson, useSession } from '@/lib/session/session';
import { ReadOnlyBanner } from '@/components/subscription/read-only-banner';
import { ReadOnlyProvider } from '@/components/subscription/read-only-provider';
import { OngoingAccesses } from '@/components/support/ongoing-accesses';
import { SupportFrame } from '@/components/support/support-frame';
import { MobileHeader } from './mobile-header';
import { MobileNav } from './mobile-nav';
import { Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { useFollowClinic } from './use-clinic-switch';
import { useSidebarCollapsed } from './use-sidebar-collapsed';

/**
 * A moldura das telas internas: menu lateral e barra do topo no computador e no
 * tablet, topo e barra de baixo no celular. A tela fica no mesmo lugar da
 * árvore nos dois, então girar o aparelho não apaga o que foi digitado.
 */
export function AppShell() {
  const person = usePerson();
  const { clinic, session } = useSession();
  // Aberta já com o tempo esgotado, a tela espera a renovação para buscar.
  const isTimeUp = session?.pending === 'SUPPORT_TIME_UP';
  const [startedTimeUp, setStartedTimeUp] = useState(isTimeUp);
  if (startedTimeUp && !isTimeUp) setStartedTimeUp(false);
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const isWide = useMediaQuery(WIDE_QUERY);

  const { menu, current } = useCurrentPage();
  useFollowClinic(menu.home);
  useLiveNotifications();
  useFollowAccountTheme();
  useScreenTop();
  const title = current?.label ?? 'Página não encontrada';
  const [collapsed, setCollapsed] = useSidebarCollapsed(!isWide);

  useEffect(() => {
    document.title = `${title} · DaskClinic`;
  }, [title]);

  return (
    <SupportFrame>
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-md bg-brand px-4 py-2 text-sm font-medium text-brand-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <div className="flex flex-1">
        {isDesktop && (
          <Sidebar
            menu={menu}
            person={person}
            current={current}
            collapsed={collapsed}
            onCollapsedChange={setCollapsed}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {isDesktop ? (
            <Topbar menu={menu} person={person} />
          ) : (
            <MobileHeader title={title} menu={menu} person={person} />
          )}
          <OngoingAccesses />
          <ReadOnlyBanner />
          <main
            id="conteudo"
            tabIndex={-1}
            className="flex flex-1 flex-col px-3.5 pt-3 pb-[84px] outline-none md:p-6"
          >
            {/* Cada clínica começa com a tela limpa. */}
            <ReadOnlyProvider key={clinic?.id}>
              {!startedTimeUp && <Outlet />}
            </ReadOnlyProvider>
          </main>
          {!isDesktop && <MobileNav menu={menu} current={current} />}
        </div>
      </div>
    </SupportFrame>
  );
}

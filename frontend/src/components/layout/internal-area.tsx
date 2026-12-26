import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import { SupportOver } from '@/components/support/support-over';
import { isPlatformProfile } from '@/lib/navigation/profile-menus';
import { useSession } from '@/lib/session/session';
import { AppShell } from './app-shell';

/** Vai para o login. Se a sessão terminou aqui, guarda a tela para a volta. */
export function LeaveToLogin() {
  const { rememberScreen, destination } = useSession();
  const { pathname, search } = useLocation();
  useEffect(() => {
    rememberScreen(pathname + search);
    // Só a tela em que a sessão terminou, e não a do login, logo depois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <Navigate to={destination} replace />;
}

/** A moldura, só para quem está no sistema, sem passo pendente e na área dele. */
export function InternalArea({ platform }: { platform: boolean }) {
  const { person, session, destination } = useSession();
  if (!person) return <LeaveToLogin />;
  if (session?.pending === 'SUPPORT_ENDED') return <SupportOver />;
  // Com o tempo esgotado, a tela fica parada atrás da janela que renova.
  if (session?.pending && session.pending !== 'SUPPORT_TIME_UP') {
    return <Navigate to={destination} replace />;
  }
  if (isPlatformProfile(person.profile) !== platform) {
    return <Navigate to={destination} replace />;
  }
  // A chave refaz a moldura ao trocar de pessoa, sem o estado da anterior.
  return <AppShell key={person.id} />;
}

import { useEffect } from 'react';
import { Navigate, useLocation } from 'react-router';
import {
  isPlatformProfile,
  PROFILE_MENUS,
} from '@/lib/navigation/profile-menus';
import { useSession } from '@/lib/session/session';
import { AppShell } from './app-shell';

/** Vai para o login. Se a sessão terminou aqui, guarda a tela para a volta. */
function LeaveToLogin() {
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
  if (session?.pending) return <Navigate to={destination} replace />;
  if (isPlatformProfile(person.profile) !== platform) {
    return <Navigate to={PROFILE_MENUS[person.profile].home} replace />;
  }
  // A chave refaz a moldura ao trocar de pessoa, sem o estado da anterior.
  return <AppShell key={person.id} />;
}

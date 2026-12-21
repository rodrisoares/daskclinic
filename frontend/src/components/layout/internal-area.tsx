import { Navigate } from 'react-router';
import {
  isPlatformProfile,
  PROFILE_MENUS,
} from '@/lib/navigation/profile-menus';
import { useSession } from '@/lib/session/session';
import { AppShell } from './app-shell';

/** A moldura, só para quem está no sistema e na área dele. */
export function InternalArea({ platform }: { platform: boolean }) {
  const { person } = useSession();
  if (!person) return <Navigate to="/" replace />;
  if (isPlatformProfile(person.profile) !== platform) {
    return <Navigate to={PROFILE_MENUS[person.profile].home} replace />;
  }
  // A chave refaz a moldura ao trocar de pessoa, sem o estado da anterior.
  return <AppShell key={person.id} />;
}

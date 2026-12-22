import { Navigate } from 'react-router';
import { useSession } from '@/lib/session/session';

/** A raiz: leva ao Início de quem está no sistema, ou ao login. */
export function HomeRedirect() {
  return <Navigate to={useSession().destination} replace />;
}

import { useState } from 'react';
import { useSession } from '@/lib/session/session';
import { useNotify } from './use-notify';

/** O "Sair". Se a API não responder, a pessoa continua dentro e fica sabendo. */
export function useSignOut(): { signOut: () => void; leaving: boolean } {
  const session = useSession();
  const notify = useNotify();
  const [leaving, setLeaving] = useState(false);

  const signOut = () => {
    if (leaving) return;
    setLeaving(true);
    session
      .signOut()
      .catch((error: unknown) => notify.apiError(error))
      .finally(() => setLeaving(false));
  };
  return { signOut, leaving };
}

import { QueryClientProvider } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Query } from '@tanstack/react-query';
import { useSession } from '@/lib/session/session';
import { createQueryClient } from './query-client';

/**
 * Os dados da API para todas as telas. Ao trocar de pessoa ou de clínica, tudo
 * o que estava guardado some, e a tela aberta busca de novo. Fica só o que é
 * igual para todos, marcado com `meta: { isPublic: true }`.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  const { person, clinic } = useSession();
  const owner = `${person?.id ?? ''}:${clinic?.id ?? ''}`;
  const lastOwner = useRef(owner);

  useLayoutEffect(() => {
    if (lastOwner.current === owner) return;
    lastOwner.current = owner;
    client.getMutationCache().clear();
    const predicate = ({ meta }: Query) => !meta?.isPublic;
    client.removeQueries({ type: 'inactive', predicate });
    // Apaga o que está na tela, larga a busca em andamento e começa outra.
    void client.resetQueries({ predicate });
  }, [client, owner]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

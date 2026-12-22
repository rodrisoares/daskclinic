import { useSavePreference } from '@/lib/account/use-save-preference';
import { useSession } from '@/lib/session/session';
import { useState } from 'react';

/**
 * Se o menu lateral está recolhido. Vale a escolha da pessoa, guardada na conta.
 * Antes dela, vale a largura da janela. Mudar de tela não o abre nem o recolhe.
 */
export function useSidebarCollapsed(
  startsCollapsed: boolean,
): [collapsed: boolean, setCollapsed: (collapsed: boolean) => void] {
  const { session } = useSession();
  /** A escolha que a API ainda não confirmou. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const save = useSavePreference('sidebarCollapsed', () => setChoice(null));

  return [
    choice ?? session?.user.sidebarCollapsed ?? startsCollapsed,
    (next) => {
      setChoice(next);
      save(next);
    },
  ];
}

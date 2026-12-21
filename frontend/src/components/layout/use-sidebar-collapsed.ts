import { useState } from 'react';
import { readStorage, writeStorage } from '@/lib/storage';

function storageKey(personId: string): string {
  return `daskclinic:menu:${personId}`;
}

/**
 * Se o menu lateral está recolhido. Vale a escolha da pessoa, guardada neste
 * aparelho. Antes dela, vale a largura da janela. Mudar de tela não o abre nem
 * o recolhe.
 */
export function useSidebarCollapsed(
  personId: string,
  startsCollapsed: boolean,
): [collapsed: boolean, setCollapsed: (collapsed: boolean) => void] {
  const [choice, setChoice] = useState(() => readStorage(storageKey(personId)));
  const collapsed =
    choice === 'collapsed' || (choice !== 'open' && startsCollapsed);

  return [
    collapsed,
    (next) => {
      const value = next ? 'collapsed' : 'open';
      writeStorage(storageKey(personId), value);
      setChoice(value);
    },
  ];
}

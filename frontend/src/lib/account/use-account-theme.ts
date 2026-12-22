import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { useSession } from '@/lib/session/session';
import type { AccountTheme } from '@/lib/session/session-api';
import type { Theme } from '@/lib/theme/theme';
import { useTheme } from '@/lib/theme/theme-context';
import { preferenceKey, useSavePreference } from './use-save-preference';

const toTheme = (theme: AccountTheme): Theme =>
  theme === 'DARK' ? 'dark' : 'light';
const toAccount = (theme: Theme): AccountTheme =>
  theme === 'dark' ? 'DARK' : 'LIGHT';

/**
 * Troca o tema na hora e o guarda na conta. Se a API recusar, volta ao que a
 * conta tem.
 */
export function useAccountTheme(): (theme: Theme) => void {
  const { setTheme } = useTheme();
  const { session } = useSession();
  const saved = useRef(session?.user.theme);
  useEffect(() => {
    saved.current = session?.user.theme;
  }, [session?.user.theme]);

  const save = useSavePreference('theme', ({ failed }) => {
    if (failed && saved.current) setTheme(toTheme(saved.current));
  });
  return (theme) => {
    setTheme(theme);
    save(toAccount(theme));
  };
}

/**
 * Dentro do sistema vale sempre o tema da conta, e não o que estava no aparelho.
 * Ele fica guardado no aparelho para as telas de entrada.
 */
export function useFollowAccountTheme(): void {
  const { setTheme } = useTheme();
  const client = useQueryClient();
  const theme = useSession().session?.user.theme;

  useLayoutEffect(() => {
    // Com uma troca a caminho, a tela já mostra a escolha mais nova.
    const saving = client.isMutating({ mutationKey: preferenceKey('theme') });
    if (theme && saving === 0) setTheme(toTheme(theme));
  }, [theme, client, setTheme]);
}

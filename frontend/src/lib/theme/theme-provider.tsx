import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { writeStorage } from '@/lib/storage';
import { applyTheme, readTheme, THEME_STORAGE_KEY } from './theme';
import type { Theme } from './theme';
import { ThemeContext } from './theme-context';

/** O tema da página. A troca vale na hora e fica guardada neste aparelho. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme);

  const [lightHolds, setLightHolds] = useState(0);

  useLayoutEffect(
    () => applyTheme(lightHolds > 0 ? 'light' : theme),
    [lightHolds, theme],
  );

  useEffect(() => {
    // A troca feita em outra aba. Sem chave, o armazenamento foi todo limpo.
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        setThemeState(readTheme());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const setTheme = useCallback((next: Theme) => {
    writeStorage(THEME_STORAGE_KEY, next);
    setThemeState(next);
  }, []);
  const holdLight = useCallback(() => {
    setLightHolds((holds) => holds + 1);
    return () => setLightHolds((holds) => holds - 1);
  }, []);
  const value = useMemo(
    () => ({ theme, setTheme, holdLight }),
    [theme, setTheme, holdLight],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

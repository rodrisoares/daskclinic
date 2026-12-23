import { createContext, useContext } from 'react';
import type { Theme } from './theme';

export interface ThemeContextValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  /**
   * Prende a página no claro, sem mudar a escolha guardada, até a função
   * devolvida ser chamada.
   */
  holdLight: () => () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme precisa do ThemeProvider.');
  return value;
}

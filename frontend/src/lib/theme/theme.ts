import { readStorage } from '@/lib/storage';

export type Theme = 'light' | 'dark';

/** O último tema usado neste aparelho. O `public/theme-init.js` lê a mesma chave. */
export const THEME_STORAGE_KEY = 'daskclinic:theme';

/** A cor da barra do navegador no celular: a mesma da barra do topo. */
export const THEME_COLORS: Record<Theme, string> = {
  light: '#ffffff',
  dark: '#25272c',
};

/** O tema guardado. Sem registro, ou com um valor estranho, vale o claro. */
export function readTheme(): Theme {
  return readStorage(THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
}

/** Aplica o tema na página: a classe do <html> e a barra do navegador. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', THEME_COLORS[theme]);
}

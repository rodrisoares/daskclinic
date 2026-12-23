import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import themeInit from '../../../public/theme-init.js?raw';
import { THEME_COLORS, THEME_STORAGE_KEY } from './theme';
import { useTheme } from './theme-context';
import { ThemeProvider } from './theme-provider';

const isDark = () => document.documentElement.classList.contains('dark');

function addThemeColor(): HTMLMetaElement {
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = THEME_COLORS.light;
  document.head.append(meta);
  return meta;
}

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle className="" />
    </ThemeProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  document.head.querySelector('meta[name="theme-color"]')?.remove();
});

describe('tema', () => {
  it('sem registro, ou com um valor estranho, abre no claro', () => {
    renderToggle().unmount();
    expect(isDark()).toBe(false);

    window.localStorage.setItem(THEME_STORAGE_KEY, 'roxo');
    renderToggle();
    expect(isDark()).toBe(false);
  });

  it('o botão troca na hora, guarda a escolha e muda a barra do navegador', async () => {
    const meta = addThemeColor();
    renderToggle();

    await userEvent.click(
      screen.getByRole('button', { name: 'Mudar para o tema escuro' }),
    );

    expect(isDark()).toBe(true);
    expect(meta.content).toBe(THEME_COLORS.dark);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await userEvent.click(
      screen.getByRole('button', { name: 'Mudar para o tema claro' }),
    );
    expect(isDark()).toBe(false);
    expect(meta.content).toBe(THEME_COLORS.light);
  });

  it('acompanha a troca feita em outra aba', () => {
    renderToggle();
    act(() => {
      window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY }),
      );
    });
    expect(isDark()).toBe(true);
  });

  it('com o armazenamento bloqueado, o botão ainda troca', async () => {
    const blocked = () => {
      throw new DOMException('bloqueado', 'SecurityError');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    renderToggle();

    await userEvent.click(screen.getByRole('button'));
    expect(isDark()).toBe(true);
  });

  it('fora do ThemeProvider, avisa o que falta', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const Lost = () => useTheme().theme;
    expect(() => render(<Lost />)).toThrow('ThemeProvider');
  });
});

describe('theme-init.js', () => {
  const run = () => {
    // O jsdom dos testes não executa <script>, então o arquivo roda por aqui.
    // eslint-disable-next-line @typescript-eslint/no-implied-eval, @typescript-eslint/no-unsafe-call
    new Function(themeInit)();
  };

  beforeEach(() => window.history.replaceState(null, '', '/entrar'));
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('no site de vendas, fica no claro mesmo com o escuro guardado', () => {
    window.history.replaceState(null, '', '/');
    const meta = addThemeColor();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    run();
    expect(isDark()).toBe(false);
    expect(meta.content).toBe(THEME_COLORS.light);
  });

  it('põe o escuro guardado antes da página, com a mesma chave e cor', () => {
    const meta = addThemeColor();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    run();
    expect(isDark()).toBe(true);
    expect(meta.content).toBe(THEME_COLORS.dark);
  });

  it('sem registro, não mexe na página', () => {
    const meta = addThemeColor();
    run();
    expect(isDark()).toBe(false);
    expect(meta.content).toBe(THEME_COLORS.light);
  });
});

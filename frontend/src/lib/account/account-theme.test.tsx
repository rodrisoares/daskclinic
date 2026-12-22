import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { AccountTheme } from '@/lib/session/session-api';
import { THEME_STORAGE_KEY } from '@/lib/theme/theme';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';

const isDark = () => document.documentElement.classList.contains('dark');
const toggle = (to: 'claro' | 'escuro') =>
  screen.getByRole('button', { name: `Mudar para o tema ${to}` });
const withTheme = (theme: AccountTheme) => ({
  ...SESSIONS.ana,
  user: { ...SESSIONS.ana.user, theme },
});

/** Cada pedido espera a resposta que o teste der. */
function onPreferences() {
  const calls: { body: unknown; reply: (ok: boolean) => void }[] = [];
  server.use(
    http.patch(apiUrl('/account/preferences'), async ({ request }) => {
      const body = await request.json();
      const ok = await new Promise<boolean>((reply) =>
        calls.push({ body, reply }),
      );
      return ok
        ? new HttpResponse(null, { status: 204 })
        : apiErrorResponse(500, 'INTERNAL_ERROR', 'Não deu para guardar.');
    }),
  );
  return calls;
}

describe('tema da conta', () => {
  it('dentro do sistema vale o da conta, e não o do aparelho', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const light = renderApp('/app/inicio', { session: withTheme('LIGHT') });
    expect(isDark()).toBe(false);
    light.unmount();

    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    renderApp('/app/inicio', { session: withTheme('DARK') });
    expect(isDark()).toBe(true);
    // As telas de entrada usam o último deste aparelho.
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('antes de entrar vale o do aparelho', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    renderApp('/entrar');
    expect(isDark()).toBe(true);
  });

  it('o botão do topo troca na hora e guarda na conta', async () => {
    const calls = onPreferences();
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(toggle('escuro'));
    expect(isDark()).toBe(true);
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toEqual({ theme: 'DARK' });
    act(() => calls[0].reply(true));
    await user.click(screen.getByRole('link', { name: 'Vendas' }));
    expect(isDark()).toBe(true);
  });

  it('se a API não guarda, volta ao da conta e avisa', async () => {
    const calls = onPreferences();
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(toggle('escuro'));
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0].reply(false));
    expect(
      await screen.findByText('Não deu para guardar.', { selector: 'p' }),
    ).toBeVisible();
    expect(isDark()).toBe(false);
  });

  it('dois cliques seguidos vão em ordem, e vale o último', async () => {
    const calls = onPreferences();
    const { user } = renderApp('/app/inicio', { as: 'ana' });
    await user.click(toggle('escuro'));
    await user.click(toggle('claro'));
    await waitFor(() => expect(calls).toHaveLength(1));
    act(() => calls[0].reply(true));
    await waitFor(() => expect(calls).toHaveLength(2));
    expect(calls.map(({ body }) => body)).toEqual([
      { theme: 'DARK' },
      { theme: 'LIGHT' },
    ]);
    expect(isDark()).toBe(false);

    // O segundo falha: a conta ficou com o primeiro.
    act(() => calls[1].reply(false));
    await screen.findByText('Não deu para guardar.', { selector: 'p' });
    expect(isDark()).toBe(true);
  });
});

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { AppCrashBoundary } from './app-crash-boundary';

/** O que quebra: a tela, a moldura, ou nada. */
const broken = vi.hoisted(() => ({ screen: false, frame: false }));

vi.mock('@/pages/placeholder-page', () => ({
  PlaceholderPage: () => {
    if (broken.screen) throw new Error('tela quebrada');
    return <p>tela de pé</p>;
  },
}));
vi.mock('@/components/layout/theme-toggle', () => ({
  ThemeToggle: () => {
    if (broken.frame) throw new Error('moldura quebrada');
    return null;
  },
}));

const received = vi.fn<(code: string | null, body: unknown) => void>();

beforeEach(() => {
  received.mockReset();
  // O React escreve no console todo erro que uma tela pega.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  server.use(
    http.post(apiUrl('/client-errors'), async ({ request }) => {
      received(request.headers.get('x-request-id'), await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
});

afterEach(() => {
  broken.screen = false;
  broken.frame = false;
  vi.restoreAllMocks();
});

const crash = () =>
  screen.getByRole('heading', { name: 'Algo deu errado' }).closest('div')!;

describe('tela quebrada', () => {
  it('avisa no lugar da tela, com o menu, e manda o código que aparece', async () => {
    broken.screen = true;
    renderApp('/app/agenda', { as: 'ana' });

    expect(screen.getByRole('navigation')).toBeInTheDocument();
    expect(crash()).toHaveTextContent(/\d{2}\/\d{2}\/\d{4} às \d{2}:\d{2}/);
    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(1));
    const [code, body] = received.mock.calls[0];
    expect(within(crash()).getByText(code!)).toBeVisible();
    expect(body).toMatchObject({ message: 'tela quebrada', kind: 'screen' });
  });

  it('"Tentar de novo" falha de novo e depois abre a tela, no mesmo endereço', async () => {
    broken.screen = true;
    const { user, router } = renderApp('/app/agenda?dia=2#topo', { as: 'ana' });
    const retry = () =>
      user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    await retry();
    expect(crash()).toBeVisible();

    broken.screen = false;
    await retry();
    expect(screen.getByText('tela de pé')).toBeVisible();
    expect(router.state.location).toMatchObject({
      pathname: '/app/agenda',
      search: '?dia=2',
      hash: '#topo',
    });
  });

  it('pelo menu ou por "Ir para o início", a outra tela abre', async () => {
    broken.screen = true;
    const { user, path } = renderApp('/app/agenda', { as: 'ana' });
    broken.screen = false;

    await user.click(screen.getByRole('link', { name: 'Ir para o início' }));
    expect(path()).toBe('/app/inicio');
    expect(screen.getByText('Para agir agora')).toBeVisible();
  });
});

describe('página inteira', () => {
  it('a moldura quebrada dá lugar ao aviso', async () => {
    broken.frame = true;
    renderApp('/app/agenda', { as: 'ana' });

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(
      screen.getByRole('link', { name: 'Ir para o início' }),
    ).toHaveAttribute('href', '/');
    await vi.waitFor(() =>
      expect(received).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ message: 'moldura quebrada', kind: 'page' }),
      ),
    );
  });

  it('fora do roteador também, e "Tentar de novo" recarrega', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    const Broken = () => {
      throw new Error('provider quebrado');
    };
    render(
      <AppCrashBoundary>
        <Broken />
      </AppCrashBoundary>,
    );

    await userEvent.click(
      screen.getByRole('button', { name: 'Tentar de novo' }),
    );
    expect(reload).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});

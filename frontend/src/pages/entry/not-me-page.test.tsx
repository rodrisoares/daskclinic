import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';

const LINK = '/nao-fui-eu#token=abc';
const invalid = () =>
  apiErrorResponse(400, 'NOT_ME_LINK_INVALID', 'Este link não vale mais.');
let confirmed = 0;

beforeEach(() => {
  confirmed = 0;
  server.use(
    http.post(apiUrl('/auth/password/not-me/preview'), () =>
      HttpResponse.json({
        browser: 'Chrome',
        os: 'Windows 10 ou 11',
        ip: '203.0.113.7',
        createdAt: '2026-12-22T17:05:00.000Z',
      }),
    ),
    http.post(apiUrl('/auth/password/not-me'), () => {
      confirmed += 1;
      return HttpResponse.json({ resetToken: 'xyz' });
    }),
    http.post(apiUrl('/auth/password/reset/preview'), () =>
      HttpResponse.json({ email: 'ana@exemplo.com' }),
    ),
  );
});

const button = () =>
  screen.findByRole('button', { name: 'Não fui eu, encerrar tudo' });

describe('não fui eu', () => {
  it('mostra o acesso, e só o botão encerra tudo e leva à senha nova', async () => {
    const { user, router, path } = renderApp(LINK, { as: 'ana' });
    await button();
    expect(screen.getByText('Chrome no Windows 10 ou 11')).toBeVisible();
    expect(screen.getByText('203.0.113.7')).toBeVisible();
    expect(confirmed).toBe(0);

    await user.click(await button());
    expect(
      await screen.findByRole('heading', { name: 'Crie uma senha nova' }),
    ).toBeVisible();
    expect(path()).toBe('/redefinir-senha');
    expect(router.state.location.hash).toBe('#token=xyz');
    expect(confirmed).toBe(1);
  });

  it('"Fui eu" volta para entrar sem mudar nada', async () => {
    const { user, path } = renderApp(LINK);
    await user.click(
      await screen.findByRole('link', { name: 'Fui eu, voltar para entrar' }),
    );
    expect(path()).toBe('/entrar');
    expect(confirmed).toBe(0);
  });

  it.each([
    ['sem o token', '/nao-fui-eu'],
    ['vencido', LINK],
  ])('um link %s só deixa voltar para entrar', async (_, link) => {
    server.use(http.post(apiUrl('/auth/password/not-me/preview'), invalid));
    renderApp(link);
    await screen.findByRole('heading', { name: 'Este link não vale mais' });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(
      screen.getByRole('link', { name: 'Voltar para entrar' }),
    ).toHaveAttribute('href', '/entrar');
  });

  it('usado em outra aba na hora do clique, mostra que não vale mais', async () => {
    server.use(http.post(apiUrl('/auth/password/not-me'), invalid));
    const { user } = renderApp(LINK);
    await user.click(await button());
    await screen.findByRole('heading', { name: 'Este link não vale mais' });
  });

  it('uma falha no clique aparece, e dá para tentar de novo', async () => {
    server.use(
      http.post(
        apiUrl('/auth/password/not-me'),
        () => apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
        { once: true },
      ),
    );
    const { user } = renderApp(LINK);
    await user.click(await button());
    await screen.findByText('Algo deu errado.');
    await user.click(await button());
    await screen.findByRole('heading', { name: 'Crie uma senha nova' });
  });
});

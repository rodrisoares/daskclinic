import { screen, waitFor, within } from '@testing-library/react';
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
        kind: 'device',
        browser: 'Chrome',
        os: 'Windows 10 ou 11',
        ip: '203.0.113.7',
        createdAt: '2026-12-22T17:05:00.000Z',
        oldEmail: null,
        newEmail: null,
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

  it('no pedido feito pela clínica, só cancela a troca', async () => {
    server.use(
      http.post(apiUrl('/auth/password/not-me/preview'), () =>
        HttpResponse.json({
          ...{ kind: 'email-request', browser: null, os: null, ip: null },
          createdAt: '2026-12-22T17:05:00.000Z',
          oldEmail: 'carla@exemplo.com',
          newEmail: 'outra@exemplo.com',
          requestedBy: { name: 'Ana Lima', clinicName: 'Clínica Modelo' },
        }),
      ),
      http.post(apiUrl('/auth/password/not-me'), () =>
        HttpResponse.json({ resetToken: null }),
      ),
    );
    const { user, path } = renderApp(LINK, { as: 'carla' });
    await user.click(
      await screen.findByRole('button', {
        name: 'Não fui eu, cancelar a troca',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Troca cancelada' }),
    ).toBeVisible();
    expect(path()).toBe('/nao-fui-eu');
    // A sessão continua: a entrada leva de volta ao sistema.
    await user.click(screen.getByRole('link', { name: 'Voltar para entrar' }));
    await waitFor(() => expect(path()).toMatch(/^\/app/));
  });

  it('na troca de e-mail, mostra os dois endereços e o que volta', async () => {
    server.use(
      http.post(apiUrl('/auth/password/not-me/preview'), () =>
        HttpResponse.json({
          kind: 'email',
          browser: 'Chrome',
          os: 'Windows',
          ip: null,
          createdAt: '2026-12-22T17:05:00.000Z',
          oldEmail: 'ana@exemplo.com',
          newEmail: 'outra@exemplo.com',
        }),
      ),
    );
    const { user, path } = renderApp(LINK);
    await screen.findByRole('heading', {
      name: 'Não reconhece esta troca de e-mail?',
    });
    expect(screen.getByText('ana@exemplo.com')).toBeVisible();
    expect(screen.getByText('outra@exemplo.com')).toBeVisible();
    expect(screen.getByText(/volta a ser o antigo/)).toBeVisible();
    expect(screen.queryByText('Endereço (IP)')).toBeNull();

    await user.click(
      screen.getByRole('button', {
        name: 'Não fui eu, desfazer e encerrar tudo',
      }),
    );
    await waitFor(() => expect(path()).toBe('/redefinir-senha'));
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
    expect(within(screen.getByRole('main')).getAllByRole('link')).toHaveLength(
      1,
    );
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

  it('não promete aviso quando quem pediu foi o suporte', async () => {
    server.use(
      http.post(apiUrl('/auth/password/not-me/preview'), () =>
        HttpResponse.json({
          ...{ kind: 'email-request', browser: null, os: null, ip: null },
          createdAt: '2026-12-22T17:05:00.000Z',
          oldEmail: 'carla@exemplo.com',
          newEmail: 'outra@exemplo.com',
          requestedBy: { name: 'A equipe da DaskClinic', clinicName: null },
        }),
      ),
    );
    renderApp(LINK);
    expect(
      await screen.findByText(/^Ao confirmar, a troca é cancelada\. A sua/),
    ).toBeVisible();
    expect(screen.getByText('A equipe da DaskClinic')).toBeVisible();
    expect(screen.queryByText('Clínica')).toBeNull();
  });
});

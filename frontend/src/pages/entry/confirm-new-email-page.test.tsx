import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';

const LINK = '/confirmar-novo-email#token=abc';
const dead = () =>
  apiErrorResponse(400, 'EMAIL_LINK_INVALID', 'Este link não vale mais.');
let api: ReturnType<typeof recordCalls>;

beforeEach(() => {
  api = recordCalls();
  // Depois de confirmar, a sessão deste navegador é conferida de novo.
  server.use(
    http.get(apiUrl('/auth/session'), () =>
      apiErrorResponse(401, 'UNAUTHENTICATED', 'Entre para continuar.'),
    ),
  );
  api.answer('post', '/auth/email-confirm/preview', () => ({
    newEmail: 'nova@exemplo.com',
  }));
});

const confirm = () => screen.findByRole('button', { name: 'Confirmar' });

describe('confirmar o e-mail novo', () => {
  it('só confirma no botão', async () => {
    api.answer(
      'post',
      '/auth/email-confirm',
      () => new HttpResponse(null, { status: 204 }),
    );
    const { user } = renderApp(LINK);
    expect(await screen.findByText('nova@exemplo.com')).toBeVisible();
    expect(api.calls).toHaveLength(1);
    await user.click(await confirm());
    expect(
      await screen.findByRole('heading', { name: 'E-mail confirmado' }),
    ).toBeVisible();
    expect(api.calls[1]).toEqual({
      ...{ path: '/auth/email-confirm', body: { token: 'abc' } },
    });
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeVisible();
  });

  it('avisa o link vencido, ao abrir ou ao confirmar', async () => {
    api.answer('post', '/auth/email-confirm', dead);
    const { user, unmount } = renderApp(LINK);
    await user.click(await confirm());
    expect(await screen.findByText('Peça outro ao suporte.')).toBeVisible();
    unmount();
    api.answer('post', '/auth/email-confirm/preview', dead);
    renderApp(LINK);
    expect(await screen.findByText('Peça outro ao suporte.')).toBeVisible();
  });

  it('sem o token, não pergunta nada', async () => {
    renderApp('/confirmar-novo-email');
    expect(await screen.findByText('Peça outro ao suporte.')).toBeVisible();
    expect(api.calls).toEqual([]);
  });

  it('deixa tentar de novo depois de uma falha', async () => {
    api.answer('post', '/auth/email-confirm', () =>
      apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.'),
    );
    const { user } = renderApp(LINK);
    await user.click(await confirm());
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(await confirm()).toBeEnabled();
  });
});

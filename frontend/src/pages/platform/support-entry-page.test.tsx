import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { clinicDetail, clinicMember, holderInvite } from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import {
  ongoingAccess,
  pastAccess,
  stubResizeObserver,
  viewedSession,
} from '@/test/support';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/clinicas/clinica-modelo/suporte';
const START = '/platform/clinics/clinica-modelo/support-access';
let api: ReturnType<typeof recordCalls>;

const clinic = () =>
  clinicDetail({
    id: 'clinica-modelo',
    name: 'Clínica Modelo',
    members: [
      clinicMember(),
      clinicMember({
        ...{ id: 'fernanda', name: 'Fernanda Lopes', role: 'RECEPTION' },
        ...{ isHolder: false, alsoAttends: false },
      }),
      clinicMember({
        ...{ id: 'marta', name: 'Marta Reis', role: 'RECEPTION' },
        ...{ isHolder: false, isActive: false, canBeViewed: false },
        deactivatedAt: '2026-12-01T15:00:00.000Z',
      }),
      clinicMember({
        ...{ id: 'julia', name: 'Júlia Ramos', role: 'RECEPTION' },
        ...{ isHolder: false, canBeViewed: false },
      }),
    ],
  });

beforeEach(() => {
  setViewportWidth(1440);
  stubResizeObserver();
  api = recordCalls();
  server.use(
    http.get(apiUrl('/platform/clinics/clinica-modelo'), () =>
      HttpResponse.json(clinic()),
    ),
    http.get(apiUrl(START), () =>
      HttpResponse.json({ items: [pastAccess()], total: 1 }),
    ),
    http.get(apiUrl('/platform/support-access'), () =>
      HttpResponse.json([ongoingAccess()]),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

type User = ReturnType<typeof renderApp>['user'];
const next = async (user: User) =>
  user.click(await screen.findByRole('button', { name: 'Continuar' }));

async function toConfirm(user: User) {
  await user.click(
    await screen.findByRole('radio', { name: /Fernanda Lopes/ }),
  );
  await next(user);
  await user.type(
    await screen.findByLabelText('Explique o motivo'),
    'Conferir a agenda',
  );
  await next(user);
  await screen.findByRole('heading', { name: 'Confirme que é você' });
}

describe('entrar pelo acesso de suporte', () => {
  it('mostra quem pode, quem não pode e os acessos', async () => {
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByRole('radio', { name: /Ana Lima/ }),
    ).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Marta Reis/ })).toBeNull();
    expect(
      screen.getByText(/entrou vendo como Ana Lima \(Dono\(a\) titular\)\./),
    ).toBeVisible();
    expect(screen.getByText('Desativada em 01/12.')).toBeVisible();
    expect(screen.getByText('É da equipe da DaskClinic.')).toBeVisible();
    expect(
      await screen.findByText('Júlia Ramos · Clínica Renova'),
    ).toBeVisible();
    expect(
      await screen.findByText('04/12 · Júlia Ramos · 12 min'),
    ).toBeVisible();
  });

  it('escolhe pela lista', async () => {
    setTableWidth(900);
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.click(await screen.findByRole('button', { name: 'Lista' }));
    expect(
      await screen.findByRole('radio', { name: 'Ver como Marta Reis' }),
    ).toBeDisabled();
    await user.click(
      screen.getByRole('radio', { name: 'Ver como Fernanda Lopes' }),
    );
    expect(
      screen.getByText(/entrou vendo como Fernanda Lopes \(Recepção\)/),
    ).toBeVisible();
  });

  it('pede o motivo e a senha, e entra no lugar da pessoa', async () => {
    api.answer('post', START, () => viewedSession('fernanda'));
    const { user, path } = renderApp(PATH, { as: 'bruno' });
    await next(user);
    expect(
      await screen.findByRole('heading', { name: 'Por quê?' }),
    ).toHaveFocus();
    await next(user);
    expect(
      await screen.findByText(
        'Explique o motivo. Ele vai no aviso para os donos.',
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    await toConfirm(user);
    const enter = screen.getByRole('button', {
      name: 'Entrar como Fernanda Lopes',
    });
    await user.click(enter);
    expect(
      await screen.findByText('Digite a sua senha para entrar.'),
    ).toBeVisible();
    await user.type(screen.getByLabelText('Sua senha'), 'Modelo#2026');
    await user.click(enter);
    expect(
      await screen.findByRole('region', { name: 'Acesso de suporte' }),
    ).toBeVisible();
    expect(path()).toBe('/app/inicio');
    expect(api.calls[0].body).toEqual({
      memberId: 'fernanda',
      reason: 'Conferir a agenda',
      password: 'Modelo#2026',
    });
  });

  it('com outro acesso aberto, oferece encerrar o outro', async () => {
    let count = 0;
    api.answer('post', START, () =>
      count++ === 0
        ? apiErrorResponse(409, 'SUPPORT_ALREADY_OPEN', 'Outro aberto.', {
            clinicName: 'Clínica Renova',
            viewedAsName: 'Patrícia Gomes',
          })
        : viewedSession('fernanda'),
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await toConfirm(user);
    await user.click(screen.getByRole('button', { name: 'Código do 2FA' }));
    await user.type(screen.getByLabelText('Código de 6 números'), '123456');
    await user.click(
      screen.getByRole('button', { name: 'Entrar como Fernanda Lopes' }),
    );
    expect(
      await screen.findByText(/Clínica Renova, vendo como Patrícia Gomes/),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'Encerrar o outro e entrar' }),
    );
    expect(
      await screen.findByRole('region', { name: 'Acesso de suporte' }),
    ).toBeVisible();
    expect(api.calls[1].body).toEqual({
      memberId: 'fernanda',
      reason: 'Conferir a agenda',
      code: '123456',
      endOther: true,
    });
  });

  it('a senha recusada aparece no campo, e o motivo não se perde', async () => {
    api.answer('post', START, () =>
      apiErrorResponse(400, 'INVALID_PASSWORD', 'A senha não confere.'),
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    await toConfirm(user);
    await user.type(screen.getByLabelText('Sua senha'), 'errada');
    await user.click(
      screen.getByRole('button', { name: 'Entrar como Fernanda Lopes' }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Sua senha')).toBeInvalid(),
    );
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(await screen.findByLabelText('Explique o motivo')).toHaveValue(
      'Conferir a agenda',
    );
  });

  it('sem ninguém que possa ser visto, não segue', async () => {
    server.use(
      http.get(apiUrl('/platform/clinics/clinica-modelo'), () =>
        HttpResponse.json(
          clinicDetail({
            id: 'clinica-modelo',
            members: [],
            holderInvite: holderInvite(),
          }),
        ),
      ),
    );
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByText(
        'Ninguém desta clínica pode ser escolhido agora.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  });
});

describe('os acessos na página da clínica', () => {
  it('vêm de 20 em 20', async () => {
    const asked: string[] = [];
    const all = Array.from({ length: 23 }, (_, index) =>
      pastAccess({ id: `p${index}`, wasUnlocked: index === 0 }),
    );
    server.use(
      http.get(apiUrl(START), ({ request }) => {
        const limit = new URL(request.url).searchParams.get('limit') ?? '';
        asked.push(limit);
        return HttpResponse.json({
          items: all.slice(0, Number(limit)),
          total: 23,
        });
      }),
    );
    const { user } = renderApp(
      '/plataforma/clinicas/clinica-modelo?aba=suporte',
      { as: 'bruno' },
    );
    expect(await screen.findByText('Mostrando 20 de 23')).toBeVisible();
    expect(screen.getByText('Com alterações')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await waitFor(() => expect(screen.queryByText(/^Mostrando/)).toBeNull());
    expect(asked).toEqual(['20', '40']);
  });

  it('leva à tela de entrar', async () => {
    const { user, path } = renderApp('/plataforma/clinicas/clinica-modelo', {
      as: 'bruno',
    });
    await user.click(
      await screen.findByRole('link', {
        name: 'Entrar pelo acesso de suporte',
      }),
    );
    expect(path()).toBe(PATH);
    expect(
      within(
        screen.getByRole('navigation', { name: 'Você está em' }),
      ).getByText('Acesso de suporte'),
    ).toBeVisible();
  });
});

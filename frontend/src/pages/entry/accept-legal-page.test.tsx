import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { api } from '@/lib/api/client';
import type { PendingDocument } from '@/lib/legal/legal-api';
import type { SessionView } from '@/lib/session/session-api';
import { SESSION_SIGNAL_KEY } from '@/lib/session/session-provider';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';

const TERMS: PendingDocument = {
  versionId: 'termos-2',
  kind: 'TERMS_OF_USE',
  version: 2,
  effectiveAt: '2026-12-08T03:00:00.000Z',
  changeSummary: 'Inclui as regras do vale-presente.',
  changeItems: [
    { title: 'Vale-presente', text: 'Como a clínica vende o vale.' },
  ],
  replaces: { version: 1, effectiveAt: '2026-09-01T03:00:00.000Z' },
  accepted: [{ version: 1, effectiveAt: '2026-09-01T03:00:00.000Z' }],
};
const PRIVACY: PendingDocument = {
  ...TERMS,
  versionId: 'privacidade-1',
  kind: 'PRIVACY_POLICY',
  version: 1,
  replaces: null,
  accepted: [],
};
const CONTRACT: PendingDocument = {
  ...TERMS,
  versionId: 'contrato-2',
  kind: 'DATA_PROCESSING_AGREEMENT',
};

const waiting = (session: SessionView): SessionView => ({
  ...session,
  pending: 'ACCEPT_LEGAL',
});

/** A API com o que falta aceitar. Cada aceite tira um da lista. */
function serveLegal(session: SessionView, documents: PendingDocument[]) {
  let left = documents;
  const sent: string[] = [];
  server.use(
    http.get(apiUrl('/legal/pending'), () => HttpResponse.json(left)),
    http.post(apiUrl('/legal/acceptances'), async ({ request }) => {
      const { versionId } = (await request.json()) as { versionId: string };
      sent.push(versionId);
      left = left.filter((item) => item.versionId !== versionId);
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(apiUrl('/auth/session'), () =>
      HttpResponse.json(left.length > 0 ? waiting(session) : session),
    ),
  );
  return { sent, change: (next: PendingDocument[]) => (left = next) };
}

const heading = (name: string) => screen.findByRole('heading', { name });
const acceptButton = () =>
  screen.getByRole('button', { name: 'Aceitar e continuar' });

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

describe('os termos mudaram', () => {
  it('mostra o que mudou, exige a marca e abre o sistema', async () => {
    const { sent } = serveLegal(SESSIONS.carla, [TERMS]);
    const { user, path } = renderApp('/app/agenda', {
      session: waiting(SESSIONS.carla),
    });
    await heading('Os termos mudaram');
    expect(path()).toBe('/aceitar-termos');
    expect(
      screen.getByText('Carla Souza · Profissional na Clínica Modelo'),
    ).toBeVisible();
    expect(
      await screen.findByText('Versão nova · vale desde 08/12/2026'),
    ).toBeVisible();
    expect(
      screen.getByText('Substitui a versão 1, de 01/09/2026.'),
    ).toBeVisible();
    expect(screen.getByText('Falta o seu aceite')).toBeVisible();
    expect(screen.getByText('Aceita')).toBeVisible();
    expect(screen.getByText('Como a clínica vende o vale.')).toBeVisible();
    const link = screen.getByRole('link', {
      name: /^Ler os Termos de uso inteiros/,
    });
    expect(link).toHaveAttribute('href', '/termos-de-uso');
    expect(link).toHaveAttribute('target', '_blank');

    await user.click(acceptButton());
    expect(
      await screen.findByText('Marque que leu e aceita para continuar.'),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.click(
      screen.getByLabelText(/^Li e aceito os Termos de uso \(versão 2\)\./),
    );
    await user.click(acceptButton());
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(sent).toEqual(['termos-2']);
  });

  it('no primeiro aceite, um por vez, sem histórico, e a marca não passa adiante', async () => {
    const first = { ...TERMS, accepted: [] };
    const { sent } = serveLegal(SESSIONS.fernanda, [first, PRIVACY]);
    const { user, path } = renderApp('/entrar', {
      session: waiting(SESSIONS.fernanda),
    });
    await heading('Antes de começar, aceite os termos');
    expect(screen.getByText('1 de 2')).toBeVisible();
    expect(
      screen.getByText(
        'Para usar a DaskClinic, leia os Termos de uso e aceite.',
      ),
    ).toBeVisible();
    expect(screen.getByText('Vale desde 08/12/2026.')).toBeVisible();
    expect(screen.queryByText('O que mudou')).toBeNull();
    expect(screen.queryByText('Falta o seu aceite')).toBeNull();

    await user.click(screen.getByRole('checkbox'));
    await user.click(acceptButton());
    expect(await screen.findByText('2 de 2')).toBeVisible();
    expect(
      screen.getByText(
        'Para usar a DaskClinic, leia a Política de privacidade e aceite.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('checkbox')).not.toBeChecked();

    await user.click(screen.getByRole('checkbox'));
    await user.click(acceptButton());
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(sent).toEqual(['termos-2', 'privacidade-1']);
  });

  it('no contrato, quem é titular aceita em nome da clínica', async () => {
    serveLegal(SESSIONS.ana, [CONTRACT]);
    renderApp('/entrar', { session: waiting(SESSIONS.ana) });
    await heading('Os termos mudaram');
    expect(
      screen.getByText('Ana Lima · Dono(a) titular da Clínica Modelo'),
    ).toBeVisible();
    expect(
      await screen.findByText(/Como titular, você aceita em nome da Clínica/),
    ).toBeVisible();
    expect(screen.getByText('Só você precisa aceitar')).toBeVisible();
    expect(screen.getByText(/só a sua entrada fica parada/)).toBeVisible();
    expect(
      screen.getByLabelText(/\(versão 2\), em nome da Clínica Modelo\./),
    ).not.toBeChecked();
  });

  it('se o documento mudou enquanto a pessoa lia, mostra o de agora', async () => {
    const legal = serveLegal(SESSIONS.carla, [TERMS]);
    const { user } = renderApp('/entrar', { session: waiting(SESSIONS.carla) });
    await screen.findByText('Termos de uso · versão 2');
    legal.change([{ ...TERMS, versionId: 'termos-3', version: 3 }]);
    server.use(
      http.post(apiUrl('/legal/acceptances'), () =>
        apiErrorResponse(409, 'LEGAL_VERSION_OUTDATED', 'Mudou de novo.'),
      ),
    );
    await user.click(screen.getByRole('checkbox'));
    await user.click(acceptButton());
    expect(await screen.findByText('Termos de uso · versão 3')).toBeVisible();
    expect(screen.queryByText('2 de 2')).toBeNull();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('com a API fora, avisa e deixa a marca', async () => {
    serveLegal(SESSIONS.carla, [TERMS]);
    const { user, path } = renderApp('/entrar', {
      session: waiting(SESSIONS.carla),
    });
    await screen.findByText('Termos de uso · versão 2');
    server.use(
      http.post(apiUrl('/legal/acceptances'), () => HttpResponse.error()),
    );
    await user.click(screen.getByRole('checkbox'));
    await user.click(acceptButton());
    expect(
      (await screen.findAllByText(/^Sem conexão com o servidor/))[0],
    ).toBeVisible();
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(path()).toBe('/aceitar-termos');
  });

  it('se a lista não chega, dá para tentar de novo', async () => {
    serveLegal(SESSIONS.carla, [TERMS]);
    server.use(
      http.get(
        apiUrl('/legal/pending'),
        () => apiErrorResponse(429, 'RATE_LIMITED', 'Aguarde.'),
        { once: true },
      ),
    );
    const { user } = renderApp('/entrar', { session: waiting(SESSIONS.carla) });
    await user.click(
      await screen.findByRole('button', { name: 'Tentar de novo' }),
    );
    expect(await screen.findByText('Termos de uso · versão 2')).toBeVisible();
  });

  it('aceito em outra aba, segue adiante', async () => {
    serveLegal(SESSIONS.carla, []);
    const { path } = renderApp('/entrar', { session: waiting(SESSIONS.carla) });
    await waitFor(() => expect(path()).toBe('/app/inicio'));
  });

  it('aceito aqui, a tela parada em outra aba sai do aceite', async () => {
    serveLegal(SESSIONS.carla, [TERMS]);
    const before = window.localStorage.getItem(SESSION_SIGNAL_KEY);
    const { user, path } = renderApp('/app/agenda', {
      session: waiting(SESSIONS.carla),
    });
    await user.click(await screen.findByRole('checkbox'));
    await user.click(acceptButton());
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    await waitFor(() =>
      expect(window.localStorage.getItem(SESSION_SIGNAL_KEY)).not.toBe(before),
    );
  });

  it('dá para sair sem aceitar', async () => {
    const { sent } = serveLegal(SESSIONS.carla, [TERMS]);
    const { user, path } = renderApp('/entrar', {
      session: waiting(SESSIONS.carla),
    });
    await user.click(
      await screen.findByRole('button', { name: 'Sair sem aceitar' }),
    );
    await waitFor(() => expect(path()).toBe('/entrar'));
    expect(sent).toEqual([]);
  });

  it('sem nada a aceitar, o endereço leva ao Início', () => {
    expect(renderApp('/aceitar-termos', { as: 'carla' }).path()).toBe(
      '/app/inicio',
    );
  });

  it('a recusa de uma tela de dentro leva ao aceite', async () => {
    serveLegal(SESSIONS.carla, [TERMS]);
    server.use(
      http.get(apiUrl('/dados'), () =>
        apiErrorResponse(403, 'LEGAL_ACCEPTANCE_REQUIRED', 'Aceite.'),
      ),
    );
    const { path } = renderApp('/app/agenda', { as: 'carla' });
    await act(async () => {
      await api.get('/dados').catch(() => undefined);
    });
    await waitFor(() => expect(path()).toBe('/aceitar-termos'));
  });
});

describe('a abertura da página', () => {
  /** O que cada leitura da sessão disse à API. */
  function watchSession() {
    const opening: (string | null)[] = [];
    server.use(
      http.get(apiUrl('/auth/session'), ({ request }) => {
        opening.push(new URL(request.url).searchParams.get('opening'));
        return HttpResponse.json(SESSIONS.carla);
      }),
    );
    return opening;
  }

  it('diz à API que abriu, e as conferências depois não dizem', async () => {
    const opening = watchSession();
    renderApp('/app/agenda', { session: undefined });
    await heading('Minha agenda');
    server.use(
      http.get(apiUrl('/dados'), () =>
        apiErrorResponse(403, 'CLINIC_REQUIRED', 'Escolha.'),
      ),
    );
    await act(async () => {
      await api.get('/dados').catch(() => undefined);
    });
    await waitFor(() => expect(opening).toEqual(['1', null]));
  });

  it('abrir só o texto de um documento não conta', async () => {
    window.history.replaceState(null, '', '/termos-de-uso');
    try {
      const opening = watchSession();
      server.use(
        http.get(apiUrl('/legal/documents/terms-of-use'), () =>
          apiErrorResponse(404, 'NOT_FOUND', 'Nada.'),
        ),
      );
      renderApp('/termos-de-uso', { session: undefined });
      await waitFor(() => expect(opening).toEqual([null]));
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });
});

describe('páginas públicas', () => {
  const serveDocument = (slug: string, isProvisional: boolean) =>
    server.use(
      http.get(apiUrl(`/legal/documents/${slug}`), () =>
        HttpResponse.json({
          kind: 'TERMS_OF_USE',
          version: 2,
          effectiveAt: '2026-12-08T03:00:00.000Z',
          body: '## Quem usa\n\nCada pessoa tem o próprio login.',
          isProvisional,
        }),
      ),
    );

  it.each([
    ['/termos-de-uso', 'terms-of-use', 'Termos de uso'],
    ['/politica-de-privacidade', 'privacy-policy', 'Política de privacidade'],
    [
      '/contrato-de-tratamento-de-dados',
      'data-processing-agreement',
      'Contrato de tratamento de dados',
    ],
  ])('%s abre sem login', async (address, slug, name) => {
    serveDocument(slug, true);
    const { path } = renderApp(address);
    expect(await heading('Quem usa')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name })).toBeVisible();
    expect(screen.getByText('Versão 2 · vale desde 08/12/2026')).toBeVisible();
    expect(
      screen.getByText('Texto provisório, até a revisão jurídica.'),
    ).toBeVisible();
    expect(document.title).toBe(`${name} · DaskClinic`);
    expect(path()).toBe(address);
  });

  it('com o texto definitivo, sem a faixa', async () => {
    serveDocument('terms-of-use', false);
    renderApp('/termos-de-uso', { as: 'carla' });
    await heading('Quem usa');
    expect(screen.queryByText(/Texto provisório/)).toBeNull();
  });

  it('sem texto publicado, só avisa; em outra falha, dá para tentar de novo', async () => {
    server.use(
      http.get(apiUrl('/legal/documents/terms-of-use'), () =>
        apiErrorResponse(
          404,
          'NOT_FOUND',
          'Este texto ainda não foi publicado.',
        ),
      ),
      http.get(apiUrl('/legal/documents/privacy-policy'), () =>
        apiErrorResponse(429, 'RATE_LIMITED', 'Aguarde.'),
      ),
    );
    const missing = renderApp('/termos-de-uso');
    expect(
      await screen.findByText('Este texto ainda não foi publicado.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    missing.unmount();

    const { user } = renderApp('/politica-de-privacidade');
    const retry = await screen.findByRole('button', { name: 'Tentar de novo' });
    serveDocument('privacy-policy', true);
    await user.click(retry);
    expect(await heading('Quem usa')).toBeVisible();
  });

  it('o rodapé do login leva aos textos, em outra aba', () => {
    renderApp('/entrar');
    const footer = screen.getByRole('contentinfo');
    expect(
      within(footer)
        .getAllByRole('link')
        .map((link) => [
          link.getAttribute('href'),
          link.getAttribute('target'),
        ]),
    ).toEqual([
      ['/termos-de-uso', '_blank'],
      ['/politica-de-privacidade', '_blank'],
    ]);
  });
});

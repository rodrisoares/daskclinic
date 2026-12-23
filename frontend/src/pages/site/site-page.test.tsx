import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { setSignedInMark } from '@/lib/session/signed-in-mark';
import { THEME_STORAGE_KEY } from '@/lib/theme/theme';
import { PRICES, server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { setViewportWidth } from '@/test/viewport';

const SOON = 'Os preços aparecem aqui em instantes.';
/** A busca se repete uma vez antes de contar como falha. */
const WAIT = { timeout: 5000 };
/** O valor grande e a conta, sem o espaço fixo do "R$". */
const text = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ');
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const links = (name: string | RegExp) =>
  screen.queryAllByRole('link', { name }).map((a) => a.getAttribute('href'));
const isDark = () => document.documentElement.classList.contains('dark');

type Options = Parameters<typeof renderApp>[1];
async function openSite(
  options?: Options,
  address: Parameters<typeof renderApp>[0] = '/',
) {
  const view = renderApp(address, options);
  // O primeiro teste carrega a página, que vem num pacote à parte.
  await screen.findByRole('heading', { level: 1 }, { timeout: 10_000 });
  return view;
}
const pricesFail = (status = 0) =>
  server.use(
    http.get(apiUrl('/prices'), () =>
      status ? new HttpResponse('fora', { status }) : HttpResponse.error(),
    ),
  );

beforeEach(() => {
  window.scrollTo = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe('site de vendas', () => {
  it('abre na raiz, com o título e os caminhos para o login e o cadastro', async () => {
    const { path } = await openSite();
    expect(path()).toBe('/');
    // O título é posto logo depois de a página aparecer.
    await waitFor(() =>
      expect(document.title).toBe(
        'DaskClinic · Sistema de gestão para clínicas de estética',
      ),
    );
    expect(new Set(links('Entrar'))).toEqual(new Set(['/entrar']));
    expect(links('Entrar')).toHaveLength(4);
    expect(links('Teste grátis')).toEqual(['/cadastro']);
    expect(new Set(links('Testar 7 dias grátis'))).toEqual(
      new Set(['/cadastro']),
    );
    expect(links(/^Termos de uso/)).toEqual(['/termos-de-uso']);
    expect(links('Ir para o sistema')).toEqual([]);
  });

  it('cada link do menu tem a sua seção na página', async () => {
    await openSite();
    const anchors = [...document.querySelectorAll('a[href^="#"]')];
    expect(anchors.length).toBeGreaterThan(10);
    for (const anchor of anchors) {
      const id = anchor.getAttribute('href')?.slice(1) ?? '';
      expect(document.getElementById(id), id).not.toBeNull();
    }
  });

  it('para quem está conectado, os botões viram "Ir para o sistema"', async () => {
    const { user, path } = await openSite({ as: 'ana' });
    expect(links(/^(Entrar|Teste grátis|Testar 7 dias)/)).toEqual([]);
    expect(new Set(links('Ir para o sistema'))).toEqual(
      new Set(['/app/inicio']),
    );
    await user.click(
      screen.getAllByRole('link', { name: 'Ir para o sistema' })[0],
    );
    expect(path()).toBe('/app/inicio');
  });

  it('leva à etapa que falta de quem ainda não terminou de entrar', async () => {
    await openSite({
      session: { ...SESSIONS.ana, pending: 'CHOOSE_CLINIC' },
    });
    expect(links('Ir para o sistema')[0]).toBe('/escolher-clinica');
  });

  it.each([
    [true, 'Ir para o sistema'],
    [false, 'Teste grátis'],
  ])(
    'abre sem a API, e a marca do navegador (%s) decide os botões',
    async (mark, name) => {
      setSignedInMark(mark);
      server.use(http.get(apiUrl('/auth/session'), () => HttpResponse.error()));
      pricesFail();
      await openSite({ session: undefined });
      expect(await screen.findByText(SOON, {}, WAIT)).toBeVisible();
      expect(links(name)[0]).toBe(mark ? '/entrar' : '/cadastro');
      expect(screen.queryByText(/Não foi possível/)).toBeNull();
      expect(screen.queryByText(/Sem conexão/)).toBeNull();
    },
  );

  it('com a API de volta, quem estava conectado entra direto, sem piscar os preços', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setSignedInMark(true);
    let isDown = true;
    let reads = 0;
    server.use(
      http.get(apiUrl('/auth/session'), () =>
        isDown ? HttpResponse.error() : HttpResponse.json(SESSIONS.ana),
      ),
      http.get(apiUrl('/prices'), () => {
        if (isDown) return HttpResponse.error();
        reads += 1;
        return HttpResponse.json(PRICES);
      }),
    );
    const { user, path } = await openSite({ session: undefined });
    await screen.findByText(SOON, {}, WAIT);
    isDown = false;
    await act(() => vi.advanceTimersByTimeAsync(10_500));
    await waitFor(() =>
      expect(links('Ir para o sistema')[0]).toBe('/app/inicio'),
    );
    expect(reads).toBe(1);
    await user.click(
      screen.getAllByRole('link', { name: 'Ir para o sistema' })[0],
    );
    expect(path()).toBe('/app/inicio');
  });

  it('é sempre claro, e a escolha volta ao sair', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const { user } = await openSite();
    expect(isDark()).toBe(false);
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY }),
      );
    });
    expect(isDark()).toBe(false);

    await user.click(screen.getAllByRole('link', { name: 'Entrar' })[0]);
    expect(isDark()).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(
      screen.getByRole('link', { name: 'DaskClinic: ir para o site' }),
    );
    await screen.findByRole('heading', { level: 1, name: /^Da avaliação/ });
    expect(isDark()).toBe(false);
  });

  it('abre na seção do endereço, sai para o alto e volta ao mesmo ponto', async () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    const jumps = vi.fn();
    window.scrollTo = jumps;
    const { user, router } = await openSite(undefined, {
      pathname: '/',
      hash: '#precos',
      key: 'pelo-link',
    });
    expect(scroll.mock.contexts).toEqual([document.getElementById('precos')]);

    vi.stubGlobal('scrollY', 1234);
    await user.click(screen.getAllByRole('link', { name: 'Entrar' })[0]);
    expect(jumps).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
    await act(() => router.navigate(-1));
    await screen.findByRole('heading', { level: 1, name: /^Da avaliação/ });
    expect(jumps).toHaveBeenLastCalledWith({ top: 1234, behavior: 'instant' });
    vi.unstubAllGlobals();
  });
});

describe('menu do celular', () => {
  it('abre, fecha e some ao escolher uma seção', async () => {
    const { user } = await openSite();
    await user.click(button('Abrir o menu'));
    const menu = document.getElementById('menu-site')!;
    expect(button('Fechar o menu')).toHaveAttribute('aria-expanded', 'true');
    expect(within(menu).getByRole('link', { name: 'Entrar' })).toBeVisible();
    await user.click(within(menu).getByRole('link', { name: 'Preços' }));
    expect(document.getElementById('menu-site')).toBeNull();
    await user.click(button('Abrir o menu'));
    await user.click(button('Fechar o menu'));
    expect(document.getElementById('menu-site')).toBeNull();
  });
});

describe('funcionalidades', () => {
  const NAMES = [
    'Agenda',
    'Link público',
    'Ficha e fotos',
    'Financeiro',
    'Pacotes',
    'Comissões',
    'Relatórios',
    'WhatsApp',
  ];
  const picture = () =>
    within(screen.getByRole('tabpanel'))
      .getByRole('img')
      .getAttribute('aria-label');

  it.each([1440, 390])(
    'cada aba mostra a sua tela, em %i px',
    async (width) => {
      setViewportWidth(width);
      const { user } = await openSite();
      const pictures = new Set<string | null>();
      for (const [index, name] of NAMES.entries()) {
        await user.click(screen.getByRole('tab', { name }));
        const panel = screen.getByRole('tabpanel', { name });
        expect(within(panel).getByText(`${index + 1} de 8`)).toBeVisible();
        pictures.add(picture());
      }
      expect(pictures.size).toBe(8);
    },
  );

  it('as setas, o Home e o End trocam de aba, em volta', async () => {
    const { user } = await openSite();
    await user.click(screen.getByRole('tab', { name: 'Agenda' }));
    for (const [key, name] of [
      ['{ArrowLeft}', 'WhatsApp'],
      ['{ArrowRight}', 'Agenda'],
      ['{ArrowDown}', 'Link público'],
      ['{ArrowUp}', 'Agenda'],
      ['{End}', 'WhatsApp'],
      ['{Home}', 'Agenda'],
      ['a', 'Agenda'],
    ]) {
      await user.keyboard(key);
      expect(screen.getByRole('tab', { name })).toHaveFocus();
      expect(screen.getByRole('tab', { selected: true })).toHaveTextContent(
        name,
      );
    }
  });
});

describe('simulador', () => {
  const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

  it('começa com 3 vagas e mostra a conta de cada ciclo', async () => {
    const { user } = await openSite();
    expect(screen.getByText('Preço com 3 vagas')).toBeVisible();
    await screen.findByText(/^No semestral/);
    expect(text()).toContain('2 × R$ 22,90 por mês');
    expect(text()).toContain(
      'No semestral, você economiza R$ 47,94 a cada 6 meses. No anual, R$ 239,70 por ano. O desconto vale só no valor base: cada vaga a mais custa R$ 22,90 por mês em qualquer ciclo.',
    );

    await user.click(button(/^Semestral/));
    expect(button(/^Semestral/)).toHaveAttribute('aria-pressed', 'true');
    for (const part of [
      'Preço no semestral com 3 vagas: R$ 706,26 por semestre',
      'Equivale a R$ 117,71 por mês.',
      '6 × R$ 79,90 = R$ 479,40, com 10% de desconto',
      '2 × R$ 137,40 (R$ 22,90 × 6 meses, sem desconto)',
      'Você economiza R$ 47,94 por semestre: no mensal, 6 meses custariam R$ 754,20.',
    ]) {
      expect(text()).toContain(part);
    }

    await user.click(button(/^Anual/));
    expect(text()).toContain('Preço no anual com 3 vagas: R$ 1.268,70 por ano');
  });

  it('a equipe muda as vagas, o preço e o botão do teste', async () => {
    const { user } = await openSite();
    await screen.findByText(/^No semestral/);
    await user.click(button('Aumentar profissionais'));
    expect(links(/com 4 vagas$/)).toEqual(['/cadastro?vagas=4']);
    await user.click(button('Não'));
    expect(links(/com 3 vagas$/)).toEqual(['/cadastro?vagas=3']);
    await user.click(button('Diminuir recepcionistas'));
    expect(
      screen.getByText(/^Fora das vagas: 1 recepcionista e/),
    ).toBeVisible();
    expect(links(/com 3 vagas$/)).toHaveLength(1);

    for (let i = 0; i < 4; i += 1) {
      await user.click(button('Diminuir profissionais'));
    }
    expect(field('Profissionais')).toHaveValue('0');
    expect(button('Diminuir profissionais')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByText('Vaga livre')).toBeVisible();
    expect(text()).toContain('nenhuma: a 1ª vaga já vem no base');
    expect(links(/com 1 vaga$/)).toEqual(['/cadastro?vagas=1']);
  });

  it('digitando, apagar não zera, e o total para em 999', async () => {
    const { user } = await openSite();
    const input = field('Profissionais');
    await user.clear(input);
    expect(input).toHaveValue('');
    expect(screen.getByText('Preço com 3 vagas')).toBeVisible();
    await user.tab();
    expect(input).toHaveValue('2');

    await user.clear(input);
    await user.type(input, '-1,5x');
    expect(input).toHaveValue('15');
    await user.clear(input);
    await user.type(input, '5000');
    expect(input).toHaveValue('998');
    expect(screen.getByText('Preço com 999 vagas')).toBeVisible();
    expect(button('Aumentar profissionais')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(button('Aumentar profissionais'));
    expect(input).toHaveValue('998');
    expect(
      within(
        screen.getByRole('list', { name: 'Quem ocupa vaga' }),
      ).getAllByRole('listitem'),
    ).toHaveLength(24);
    expect(screen.getByText('+976')).toBeVisible();

    await user.click(button('Não'));
    await user.click(button('Aumentar profissionais'));
    expect(input).toHaveValue('999');
    await user.click(button('Sim'));
    expect(input).toHaveValue('998');
  });

  it('sem desconto na tabela, não promete economia', async () => {
    server.use(
      http.get(apiUrl('/prices'), () =>
        HttpResponse.json({
          ...PRICES,
          semiannualDiscountPct: 0,
          annualDiscountPct: 0,
        }),
      ),
    );
    const { user } = await openSite();
    await waitFor(() => expect(text()).toContain('R$ 125,70 por mês'));
    expect(text()).not.toContain('economiza');
    await user.click(button(/^Anual/));
    expect(text()).not.toContain('economiza');
    expect(text()).not.toContain('de desconto');
  });

  it.each([{}, [], { ...PRICES, baseMonthlyCents: 'x' }])(
    'uma resposta sem os valores conta como falha: %j',
    async (body) => {
      server.use(http.get(apiUrl('/prices'), () => HttpResponse.json(body)));
      await openSite();
      expect(await screen.findByText(SOON, {}, WAIT)).toBeVisible();
      expect(text()).not.toContain('NaN');
    },
  );

  it.each([0, 500, 503, 429])(
    'com a API fora (%i), some só o valor, e ele volta sozinho',
    async (status) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      pricesFail(status);
      await openSite();
      expect(await screen.findByText(SOON, {}, WAIT)).toBeVisible();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(screen.queryByText('Carregando os preços...')).toBeNull();
      expect(links(/com 3 vagas$/)).toEqual(['/cadastro?vagas=3']);
      // O que guarda o lugar não aparece nem é lido.
      for (const node of screen.queryAllByText(/R\$\s88,88/)) {
        expect(node.closest('.invisible')).not.toBeNull();
        expect(node.closest('[aria-hidden]')).not.toBeNull();
      }

      server.use(http.get(apiUrl('/prices'), () => HttpResponse.json(PRICES)));
      await act(() => vi.advanceTimersByTimeAsync(10_500));
      await waitFor(() => expect(screen.queryByText(SOON)).toBeNull());
      expect(text()).toContain('Preço no mensal com 3 vagas: R$ 125,70');
    },
  );
});

describe('perguntas', () => {
  it('abre uma resposta por vez, e o segundo toque fecha', async () => {
    const { user } = await openSite();
    const first = button('Preciso de cartão para testar?');
    const second = button('Como eu pago?');
    await user.click(first);
    expect(
      screen.getByRole('region', { name: 'Preciso de cartão para testar?' }),
    ).toBeVisible();
    await user.click(second);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText(/^Por enquanto, por PIX/)).toBeVisible();
    await user.click(second);
    expect(screen.queryByText(/^Por enquanto, por PIX/)).toBeNull();
  });
});

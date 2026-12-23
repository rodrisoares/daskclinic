import { act, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionView } from '@/lib/session/session-api';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { sessionIn } from '@/test/subscription';
import { setViewportWidth } from '@/test/viewport';

const HOME = '/app/inicio';
const SOON = 'Ainda não disponível nesta versão.';

/** Os títulos dos cartões, na ordem da tela. */
const cards = () =>
  within(screen.getByRole('main'))
    .getAllByRole('heading', { level: 2 })
    .map(({ textContent }) => textContent);
const numbers = () =>
  within(screen.getByRole('main'))
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent?.replace('Em breve', ''));
const button = (name: string) => screen.findByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({
    now: new Date('2026-12-08T12:20:00Z'),
    toFake: ['Date', 'setInterval', 'clearInterval'],
  });
});
afterEach(() => {
  vi.useRealTimers();
});

describe('no computador', () => {
  it('o dono que atende', async () => {
    renderApp(HOME, { session: SESSIONS.ana });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bom dia, Ana' }),
    ).toBeVisible();
    expect(
      screen.getByText('Terça, 8 de dezembro de 2026 · 09:20 · Clínica Modelo'),
    ).toBeVisible();
    expect(cards()).toEqual([
      'Metas de dezembro',
      'Para agir agora',
      'Sua agenda hoje',
      'Caixa do dia',
      'Conversão das avaliações',
      'Dinheiro parado',
      'Aniversariantes',
      'Primeiros passos',
    ]);
    expect(numbers()).toEqual([
      'Atendimentos hoje',
      'Previsto para hoje',
      'Faltas hoje',
      'Atendimentos no mês',
      'Faturamento no mês',
      'Faltas no mês',
    ]);
    // Os oito cartões e os seis números.
    expect(screen.getAllByText('Em breve')).toHaveLength(14);
  });

  it('o dono que não atende não tem agenda própria', async () => {
    const [clinic] = SESSIONS.ana.clinics;
    const session: SessionView = {
      ...SESSIONS.ana,
      clinics: [{ ...clinic, alsoAttends: false }],
    };
    renderApp(HOME, { session });
    expect(await screen.findByText('Caixa do dia')).toBeVisible();
    expect(cards()).not.toContain('Sua agenda hoje');
  });

  it('a recepção', async () => {
    const { user } = renderApp(HOME, { session: SESSIONS.fernanda });
    await user.click(await button('Vender pacote'));
    expect(await screen.findAllByText(SOON, { selector: 'p' })).toHaveLength(
      cards().length + 1,
    );
    expect(cards()).toEqual([
      'Para agir agora',
      'Agenda de hoje',
      'Caixa do dia',
      'Filas',
      'Listas de contato',
      'Aniversariantes',
      'Primeiros passos',
    ]);
    expect(numbers()).toHaveLength(6);
    expect(await button('Novo agendamento')).toBeVisible();
  });

  it('profissional: sem dinheiro da clínica, e a agenda abre', async () => {
    const { user, path } = renderApp(HOME, { session: SESSIONS.carla });
    expect(
      await screen.findByText('Terça, 8 de dezembro de 2026 · 09:20'),
    ).toBeVisible();
    expect(cards()).toEqual([
      'Próximo paciente',
      'Para agir agora',
      'Minha agenda de hoje',
      'Pós-atendimento das suas pacientes',
      'Lista de espera',
      'Meus números',
      'Meus orçamentos em aberto',
      'Primeiros passos',
    ]);
    const main = within(screen.getByRole('main'));
    await user.click(main.getByRole('link', { name: 'Minha agenda' }));
    expect(path()).toBe('/app/agenda');
  });

  it('em somente leitura, os botões ganham o cadeado', async () => {
    const { user } = renderApp(HOME, {
      session: sessionIn('READ_ONLY', 'fernanda'),
    });
    const add = await button('Novo agendamento');
    expect(add).toHaveAttribute('aria-disabled', 'true');
    await user.click(add);
    expect(
      await screen.findByRole('dialog', {
        name: 'A clínica está em somente leitura',
      }),
    ).toBeVisible();
  });
});

describe('no celular', () => {
  beforeEach(() => setViewportWidth(390));

  it('o dono: a data curta, os números na faixa e sem os botões', async () => {
    renderApp(HOME, { session: SESSIONS.ana });
    expect(await screen.findByText('Bom dia, Ana')).toBeVisible();
    expect(screen.getByText('Terça, 8 de dezembro · 09:20')).toBeVisible();
    expect(screen.getByText('Deslize para ver os 6')).toBeVisible();
    expect(cards()).toEqual([
      'Sua agenda hoje',
      'Para agir agora',
      'Números',
      'Dinheiro parado',
      'Aniversariantes',
      'Primeiros passos',
    ]);
    expect(screen.queryByRole('button', { name: 'Novo orçamento' })).toBeNull();
  });

  it('a recepção vê as filas nos números', async () => {
    renderApp(HOME, { session: SESSIONS.fernanda });
    expect(await screen.findByText('Deslize para ver os 8')).toBeVisible();
    expect(numbers().slice(5, 7)).toEqual([
      'Pós-atendimento',
      'Lista de espera',
    ]);
    expect(cards()).not.toContain('Filas');
  });
});

it('a saudação muda com a tela aberta', async () => {
  vi.setSystemTime(new Date('2026-12-08T14:59:50Z'));
  renderApp(HOME, { session: SESSIONS.carla });
  expect(await screen.findByText('Bom dia, Carla')).toBeVisible();
  act(() => {
    vi.advanceTimersByTime(30_000);
  });
  expect(screen.getByText('Boa tarde, Carla')).toBeVisible();
});

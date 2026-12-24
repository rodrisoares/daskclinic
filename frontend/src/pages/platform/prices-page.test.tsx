import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { PlatformPrices } from '@/lib/platform/prices-api';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  dayIn,
  nextTable,
  platformPrices,
  priceTable,
  scheduledPrices,
} from '@/test/platform';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { setTableWidth } from '@/test/table-size';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/plataforma/planos';
let prices: PlatformPrices;
let api: ReturnType<typeof recordCalls>;

beforeEach(() => {
  setViewportWidth(1440);
  setTableWidth();
  prices = platformPrices();
  api = recordCalls();
  server.use(
    http.get(apiUrl('/platform/prices'), () => HttpResponse.json(prices)),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const REVIEW = 'Ver o que muda e salvar';
const setDate = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('Planos e preços', () => {
  it('mostra a tabela em vigor, o histórico e o que vem depois', async () => {
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByRole('heading', {
        name: 'Tabela em vigor: Tabela 2',
      }),
    ).toBeVisible();
    expect(
      screen.getByText(/para clínicas novas e desde 01\/10\/2026/),
    ).toBeVisible();
    expect(screen.getAllByText(/em breve/i).length).toBeGreaterThan(2);
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
  });

  it('prepara a próxima tabela, com o aviso do que não volta atrás', async () => {
    api.answer('post', '/platform/prices', scheduledPrices);
    const { user } = renderApp(PATH, { as: 'bruno' });
    const base = await screen.findByLabelText('Valor base (R$)');
    await user.clear(base);
    await user.type(base, '89,90');
    await user.tab();
    const bar = within(
      await screen.findByRole('region', { name: 'Alterações não salvas' }),
    );
    expect(bar.getByText(/^1 alteração não salva/)).toBeVisible();
    expect(bar.getByText(/^Escolha as duas datas/)).toBeVisible();
    expect(bar.getByRole('button', { name: REVIEW })).toBeDisabled();
    setDate('Clínicas novas pagam a partir de', dayIn(0));
    setDate('Clínicas atuais pagam a partir de', dayIn(40));
    await user.click(bar.getByRole('button', { name: REVIEW }));

    const window = within(
      await screen.findByRole('dialog', {
        name: 'Antes de salvar, veja o que muda',
      }),
    );
    const save = window.getByRole('button', { name: 'Salvar' });
    expect(save).toBeDisabled();
    await user.click(window.getByRole('checkbox'));
    await user.click(save);
    expect(
      await screen.findByText(/^Tabela 3 agendada/, { selector: 'p' }),
    ).toBeInTheDocument();
    expect(api.calls[0].body).toEqual({
      ...{ baseMonthlyCents: 8990, seatMonthlyCents: 2290 },
      ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
      ...{ newClinicsFrom: dayIn(0), existingClinicsFrom: dayIn(40) },
    });
    expect(
      await screen.findByRole('heading', {
        name: 'Mudança agendada: Tabela 3',
      }),
    ).toBeVisible();
    expect(screen.queryByLabelText('Valor base (R$)')).toBeNull();
  });

  it('descarta o que foi mudado', async () => {
    const { user } = renderApp(PATH, { as: 'bruno' });
    const pct = await screen.findByLabelText('Desconto anual (%)');
    await user.clear(pct);
    await user.type(pct, '30');
    await user.click(await screen.findByRole('button', { name: 'Descartar' }));
    expect(pct).toHaveValue('25');
  });

  it('cancela a mudança com a senha', async () => {
    prices = scheduledPrices();
    let reply: () => object = () =>
      apiErrorResponse(400, 'INVALID_PASSWORD', 'x');
    api.answer('post', '/platform/prices/t3/cancel', () => reply());
    const { user } = renderApp(PATH, { as: 'bruno' });
    await user.click(
      await screen.findByRole('button', { name: 'Cancelar a mudança' }),
    );
    const window = within(
      await screen.findByRole('dialog', { name: /para a Tabela 3$/ }),
    );
    expect(
      window.getByRole('button', { name: 'Manter a mudança' }),
    ).toBeVisible();
    await user.type(
      window.getByLabelText('Sua senha, para confirmar'),
      'senha',
    );
    const confirm = window.getByRole('button', { name: 'Cancelar a mudança' });
    await user.click(confirm);
    expect(await window.findByText('Senha incorreta.')).toBeVisible();
    reply = () => platformPrices();
    await user.type(
      window.getByLabelText('Sua senha, para confirmar'),
      'senha',
    );
    await user.click(confirm);
    expect(
      await screen.findByText(/^Mudança cancelada/, { selector: 'p' }),
    ).toBeInTheDocument();
  });

  it('não deixa cancelar a que já começou, e abre a próxima', async () => {
    const started = nextTable({
      ...{ status: 'IN_FORCE', validFrom: '2026-12-01T03:00:00.000Z' },
    });
    prices = platformPrices({
      current: started,
      change: {
        ...{ table: started, replaces: priceTable() },
        canCancel: false,
      },
    });
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByText(/As atuais ainda pagam a Tabela 2/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Cancelar a mudança' }),
    ).toBeNull();
    expect(screen.getByLabelText('Valor base (R$)')).toBeVisible();
  });

  it('abre em branco quando nenhuma tabela começou', async () => {
    prices = platformPrices({ current: null, history: [] });
    renderApp(PATH, { as: 'bruno' });
    expect(
      await screen.findByRole('heading', { name: 'Nenhuma tabela em vigor' }),
    ).toBeVisible();
    expect(screen.getByLabelText('Valor base (R$)')).toHaveValue('');
    expect(screen.queryByRole('button', { name: REVIEW })).toBeNull();
  });

  it('mostra a falha e tenta de novo', async () => {
    let broken = true;
    server.use(
      http.get(apiUrl('/platform/prices'), () =>
        broken
          ? apiErrorResponse(500, 'INTERNAL_ERROR', 'Algo deu errado.')
          : HttpResponse.json(prices),
      ),
    );
    const { user } = renderApp(PATH, { as: 'bruno' });
    const retry = await screen.findByRole(
      'button',
      { name: 'Tentar de novo' },
      { timeout: 5000 },
    );
    broken = false;
    await user.click(retry);
    await waitFor(() =>
      expect(screen.getByText('Histórico das tabelas')).toBeVisible(),
    );
  });
});

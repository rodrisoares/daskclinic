// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { lockedView, subscriptionView } from '@/test/subscription';
import { planNotice, readOnlyBannerText } from './plan-notice';

const at = (now: string) => ({
  clinicName: 'Clínica Modelo',
  timeZone: 'America/Sao_Paulo',
  now: Date.parse(now),
});
const trial = subscriptionView({
  situation: 'TRIAL',
  trialEndsAt: '2026-12-12T02:59:59.999Z',
});
const overdue = subscriptionView({
  situation: 'PAST_DUE',
  pastDueSince: '2026-12-10T15:00:00.000Z',
  graceEndsAt: '2026-12-18T02:59:59.999Z',
});

describe('o quadro do teste', () => {
  it.each([
    ['2026-12-07T15:00:00Z', undefined, undefined],
    [
      '2026-12-08T12:20:00Z',
      'Faltam 3 dias do seu teste grátis',
      'Hoje: faltam 3 dias',
    ],
    [
      '2026-12-09T12:20:00Z',
      'Faltam 2 dias do seu teste grátis',
      'Hoje: faltam 2 dias',
    ],
    [
      '2026-12-10T12:20:00Z',
      'Seu teste grátis acaba amanhã',
      'Hoje: falta 1 dia',
    ],
    // 23:30 do último dia em São Paulo já é o dia seguinte em UTC.
    ['2026-12-12T02:30:00Z', 'Seu teste grátis acaba hoje', 'Hoje: último dia'],
  ])('em %s: %s', (now, title, label) => {
    const notice = planNotice(trial, at(now));
    expect(notice?.title).toBe(title);
    expect(notice?.currentLabel).toBe(label);
  });

  it('conta até quando vai e o que acontece depois', () => {
    const notice = planNotice(trial, at('2026-12-08T12:20:00Z'));
    expect(notice).toMatchObject({
      chip: 'Até sex, 11/12',
      text: 'O teste da Clínica Modelo vai até sexta, 11/12, às 23:59. Até lá, dá para mudar as vagas em Meu plano, sem custo. Sem pagamento, a partir de 12/12 a clínica fica em somente leitura: você e a equipe veem tudo, mas não dá para criar nem alterar. Os dados continuam guardados.',
      dismiss: { until: '11/12', short: 'Teste grátis até sex, 11/12.' },
      pinned: null,
    });
  });
});

it('o atraso mostra o prazo extra, sem dispensar', () => {
  expect(planNotice(overdue, at('2026-12-11T12:00:00Z'))).toMatchObject({
    title: 'Pagamento atrasado desde 10/12',
    chip: 'Prazo extra até qui, 17/12',
    text: 'Pague até quinta, 17/12, para a clínica não entrar em somente leitura. Até lá, tudo funciona normalmente.',
    steps: [
      { title: 'Vencimento', detail: 'qui, 10/12' },
      { title: 'Prazo extra de 7 dias', detail: '11/12 a 17/12' },
      { title: 'Somente leitura', detail: 'a partir de 18/12' },
    ],
    currentLabel: 'Hoje: faltam 7 dias',
    dismiss: null,
  });
  expect(planNotice(overdue, at('2026-12-17T12:00:00Z'))?.currentLabel).toBe(
    'Hoje: último dia',
  );
});

it('a somente leitura diz o que acabou', () => {
  const now = at('2026-12-23T12:00:00Z');
  const afterTrial = planNotice(lockedView(), now);
  expect(afterTrial?.text).toMatch(/^O teste grátis acabou em 11\/12\. Você/);
  expect(afterTrial).toMatchObject({ chip: 'Desde sáb, 12/12', current: 1 });

  const afterGrace = planNotice(
    {
      ...overdue,
      situation: 'READ_ONLY',
      readOnlyBecause: 'PAST_DUE',
      readOnlySince: '2026-12-18T03:00:00.000Z',
    },
    now,
  );
  expect(afterGrace?.text).toMatch(/^O prazo extra acabou em 17\/12\. Você/);
  expect(afterGrace).toMatchObject({ chip: 'Desde sex, 18/12', current: 2 });
});

it('a cancelada conta os 90 dias', () => {
  const canceled = subscriptionView({
    situation: 'CANCELED',
    canceledAt: '2026-12-21T15:00:00.000Z',
    purgeAt: '2027-03-22T02:59:59.999Z',
  });
  expect(planNotice(canceled, at('2026-12-21T15:00:00Z'))).toMatchObject({
    chip: 'Em 21/12/2026',
    currentLabel: 'Agora: faltam 90 dias',
    pinned: 'Este aviso fica fixo até a reativação ou o fim do prazo.',
  });
});

it('sem nada a avisar, não há quadro', () => {
  expect(planNotice(subscriptionView(), at('2026-12-21T15:00:00Z'))).toBeNull();
});

it('a faixa muda com a situação e com o papel', () => {
  expect([
    readOnlyBannerText('READ_ONLY', 'Clínica Modelo', false),
    readOnlyBannerText('CANCELED', 'Studio Derme', false),
    readOnlyBannerText('READ_ONLY', 'Clínica Modelo', true),
    readOnlyBannerText('CANCELED', 'Clínica Modelo', true),
  ]).toEqual([
    'A Clínica Modelo está em somente leitura por enquanto. Dá para ver a agenda e as fichas, mas não criar nem alterar. Para saber mais, fale com quem é dono da clínica.',
    'A assinatura de Studio Derme foi cancelada. Dá para ver, mas não criar nem alterar. Para saber mais, fale com quem é dono da clínica.',
    'A clínica está em somente leitura. Dá para ver tudo, mas não criar nem alterar.',
    'A assinatura foi cancelada. Dá para ver tudo, mas não criar nem alterar.',
  ]);
});

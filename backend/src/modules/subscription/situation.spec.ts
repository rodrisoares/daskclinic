import { endOfDay } from '../../common/utils/zoned-time';
import { TEST_AUTH_ENV } from '../../test/api/test-api';
import {
  graceEnd,
  isReadOnly,
  lockDate,
  type SituationSource,
  situationOf,
} from './situation';
import { noticeEmail, noticeText } from './subscription-texts';

const timezone = 'America/Sao_Paulo';
const TRIAL_END = new Date('2026-12-12T02:59:59.999Z');
const source = (
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'READ_ONLY' | 'CANCELED',
  dates: { trialEndsAt?: Date; pastDueSince?: Date } = {},
): SituationSource => ({
  timezone,
  blockedAt: null,
  subscription: { status, trialEndsAt: null, pastDueSince: null, ...dates },
});

it('o fim do dia é o do relógio da clínica', () => {
  const noon = new Date('2026-12-11T15:00:00Z');
  expect(endOfDay(noon, timezone)).toEqual(TRIAL_END);
  expect(endOfDay(noon, 'America/Manaus').toISOString()).toBe(
    '2026-12-12T03:59:59.999Z',
  );
  expect(endOfDay(TRIAL_END, timezone, 7).toISOString()).toBe(
    '2026-12-19T02:59:59.999Z',
  );
});

it('o teste trava na hora exata, sem esperar a tarefa', () => {
  const trial = source('TRIAL', { trialEndsAt: TRIAL_END });
  expect(situationOf(trial, TRIAL_END)).toBe('TRIAL');
  expect(situationOf(trial, new Date(TRIAL_END.getTime() + 1))).toBe(
    'READ_ONLY',
  );
});

it('a clínica atrasada funciona até o fim do 7º dia', () => {
  const pastDueSince = new Date('2026-12-11T02:59:59.999Z');
  const late = source('PAST_DUE', { pastDueSince });
  const end = graceEnd(pastDueSince, timezone);
  expect(end.toISOString()).toBe('2026-12-18T02:59:59.999Z');
  expect(lockDate(late)).toEqual(end);
  expect(situationOf(late, end)).toBe('PAST_DUE');
  expect(situationOf(late, new Date(end.getTime() + 1))).toBe('READ_ONLY');
});

it('o bloqueio vale mais que a assinatura, e sem assinatura tudo funciona', () => {
  const blocked = { ...source('ACTIVE'), blockedAt: new Date() };
  expect(situationOf(blocked)).toBe('BLOCKED');
  expect(situationOf(source('CANCELED'))).toBe('CANCELED');
  expect(situationOf({ timezone })).toBe('ACTIVE');
  expect(lockDate({ timezone })).toBeNull();
  expect(
    (['ACTIVE', 'READ_ONLY', 'CANCELED', 'BLOCKED'] as const).map(isReadOnly),
  ).toEqual([false, true, true, false]);
});

describe('textos dos avisos', () => {
  const clinic = { name: 'Clínica Modelo', timezone };

  it('no teste, dizem o último dia e o que muda depois', () => {
    const text = noticeText('TRIAL_3_DAYS', clinic, TRIAL_END, 'TRIAL');
    expect(text.title).toBe('Faltam 3 dias do seu teste grátis');
    expect(text.body).toBe(
      'O teste da Clínica Modelo vai até sexta, 11/12, às 23:59. Até lá, dá para mudar as vagas em Meu plano, sem custo. Sem pagamento, a partir de 12/12 a clínica fica em somente leitura: você e a equipe veem tudo, mas não dá para criar nem alterar. Os dados continuam guardados.',
    );
    expect(noticeText('TRIAL_1_DAY', clinic, TRIAL_END, 'TRIAL').title).toBe(
      'Seu teste grátis acaba amanhã',
    );
  });

  it('na trava, dizem o que acabou, e o e-mail leva a Meu plano', () => {
    Object.assign(process.env, TEST_AUTH_ENV);
    const text = noticeText('READ_ONLY', clinic, TRIAL_END, 'TRIAL');
    expect(text.body).toMatch(/^O teste grátis acabou em 11\/12\. /);
    expect(noticeText('READ_ONLY', clinic, TRIAL_END, 'PAST_DUE').body).toMatch(
      /^O prazo extra acabou em 11\/12\. /,
    );
    const { content } = noticeEmail('ana@exemplo.com', text);
    expect(content.subject).toBe('A Clínica Modelo está em somente leitura');
    expect(content.button?.url).toMatch(/\/app\/administracao\/plano$/);
  });
});

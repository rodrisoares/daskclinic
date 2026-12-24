// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  clinicSummary as clinic,
  holderInvite as invite,
} from '@/test/platform';
import {
  aClinic,
  activityText,
  attentionCards,
  clinicAlert,
  cycleText,
  freeSeatsText,
  holderText,
  isBeforePaying,
  withoutPeriod,
} from './clinic-texts';

/** 08/12/2026, 09:15 em Brasília. */
const NOW = Date.parse('2026-12-08T12:15:00.000Z');
const endOf = (day: string) =>
  new Date(Date.parse(`${day}T02:59:59.999Z`) + 24 * 60 * 60_000).toISOString();
const textOf = (changes: Parameters<typeof clinic>[0]) =>
  clinicAlert(clinic(changes), NOW)?.text;

describe('clinicAlert', () => {
  it('não diz nada da clínica em dia', () => {
    expect(clinicAlert(clinic(), NOW)).toBeNull();
  });

  it('conta o fim do teste, com o tom de quem está perto', () => {
    const trial = (day: string) =>
      clinicAlert(clinic({ situation: 'TRIAL', trialEndsAt: endOf(day) }), NOW);
    expect(trial('2026-12-08')).toEqual({
      tone: 'error',
      text: 'O teste termina hoje, 08/12. Sem pagamento, vai para somente leitura.',
    });
    expect(trial('2026-12-09')?.text).toMatch(
      /^O teste termina amanhã, 09\/12/,
    );
    expect(trial('2026-12-11')).toEqual({
      tone: 'warning',
      text: 'O teste termina em 11/12.',
    });
    expect(trial('2026-12-14')).toBeNull();
  });

  it('diz de onde veio a clínica criada hoje', () => {
    const base = {
      situation: 'TRIAL' as const,
      trialEndsAt: endOf('2026-12-15'),
      createdAt: '2026-12-08T11:00:00.000Z',
    };
    expect(textOf(base)).toBe(
      'Nova hoje, pelo cadastro do site. Teste até 15/12.',
    );
    expect(textOf({ ...base, createdByPlatform: true })).toContain(
      'criada pela equipe da DaskClinic',
    );
  });

  it('conta a tolerância', () => {
    const grace = (day: string) =>
      textOf({ situation: 'PAST_DUE', graceEndsAt: endOf(day) });
    expect(grace('2026-12-08')).toBe('A tolerância termina hoje.');
    expect(grace('2026-12-09')).toBe('A tolerância termina amanhã, 09/12.');
    expect(grace('2026-12-12')).toBe('Tolerância até 12/12.');
  });

  it('mostra o convite de quem vai ser titular, em cada situação', () => {
    const of = (changes: Parameters<typeof invite>[0]) =>
      textOf({
        situation: 'TRIAL',
        holder: null,
        holderInvite: invite({
          expiresAt: '2026-12-15T12:00:00.000Z',
          ...changes,
        }),
      });
    expect(of({})).toBe(
      'Convite pendente: simone@exemplo.com tem até 15/12 para aceitar. O teste só começa no aceite.',
    );
    expect(
      of({
        status: 'EXPIRED',
        newInviteRequestedAt: '2026-12-16T12:00:00.000Z',
      }),
    ).toBe(
      'O convite para simone@exemplo.com venceu em 15/12. A pessoa pediu outro.',
    );
    expect(of({ status: 'DECLINED' })).toBe(
      'Convite recusado por simone@exemplo.com.',
    );
  });

  it('põe o bloqueio na frente do resto, sem ponto dobrado', () => {
    expect(
      textOf({
        situation: 'BLOCKED',
        holderInvite: invite(),
        blocked: {
          at: '2026-12-07T12:00:00.000Z',
          kind: 'ABUSE',
          reason: 'Envio em massa.',
          byName: 'Bruno',
        },
      }),
    ).toBe('Bloqueada desde 07/12: Envio em massa (abuso).');
  });

  it('explica a somente leitura e o cancelamento', () => {
    const readOnly = {
      situation: 'READ_ONLY' as const,
      readOnlySince: '2026-12-05T12:00:00.000Z',
    };
    expect(textOf({ ...readOnly, readOnlyBecause: 'TRIAL' })).toBe(
      'Em somente leitura desde 05/12: o teste terminou sem pagamento.',
    );
    expect(textOf({ ...readOnly, readOnlyBecause: 'PAST_DUE' })).toContain(
      'a tolerância terminou',
    );
    expect(
      textOf({
        situation: 'CANCELED',
        canceledAt: '2026-12-01T12:00:00.000Z',
        purgeAt: '2027-03-01T12:00:00.000Z',
      }),
    ).toBe('Cancelada em 01/12. Os dados são eliminados em 01/03/2027.');
  });
});

describe('os textos de uma clínica', () => {
  it('mostra o ciclo, com o valor só para quem o recebe', () => {
    expect(cycleText(clinic())).toMatch(/^Mensal · R\$\s148,60 por mês$/);
    expect(cycleText(clinic({ monthlyCents: null }))).toBe('Mensal');
  });

  it('conta as vagas livres', () => {
    expect(freeSeatsText(clinic({ seats: 4, usedSeats: 3 }))).toBe('1 livre');
    expect(freeSeatsText(clinic({ seats: 5, usedSeats: 3 }))).toBe('2 livres');
    expect(freeSeatsText(clinic({ seats: 3, usedSeats: 4 }))).toBe('');
  });

  it('diz quem é titular, ou quem foi convidado', () => {
    expect(holderText(clinic())).toBe('Ana Lima · ana@exemplo.com');
    expect(holderText(clinic({ holder: null, holderInvite: invite() }))).toBe(
      'Simone Barros · simone@exemplo.com',
    );
    expect(holderText(clinic({ holder: null }))).toBe('Sem titular');
  });

  it('sabe quem ainda não paga', () => {
    expect(isBeforePaying(clinic({ situation: 'TRIAL' }))).toBe(true);
    expect(
      isBeforePaying(
        clinic({ situation: 'READ_ONLY', readOnlyBecause: 'TRIAL' }),
      ),
    ).toBe(true);
    expect(isBeforePaying(clinic())).toBe(false);
  });

  it('trata os textos soltos', () => {
    expect(activityText(null, NOW)).toBe('ainda não houve');
    expect(activityText('2026-12-08T10:02:00.000Z', NOW)).toBe('hoje, 07:02');
    expect(withoutPeriod(' Uso indevido. ')).toBe('Uso indevido');
    expect(aClinic('Clínica Modelo')).toBe('a Clínica Modelo');
    expect(aClinic('Studio Lumi')).toBe('Studio Lumi');
  });
});

describe('attentionCards', () => {
  it('conta o "hoje" no relógio da clínica', () => {
    // 01:00 de 09/12 em Brasília ainda é 08/12 no Acre.
    const [card] = attentionCards(
      {
        graces: [
          {
            ...{ id: 'a', name: 'Acre', timezone: 'America/Rio_Branco' },
            endsAt: '2026-12-09T04:59:59.999Z',
          },
        ],
        ...{ trials: [], fresh: [] },
      },
      Date.parse('2026-12-09T04:00:00.000Z'),
    );
    expect(card.tag).toBe('Hoje');
  });

  it('não mostra cartão sem caso', () => {
    expect(attentionCards({ trials: [], graces: [], fresh: [] }, NOW)).toEqual(
      [],
    );
  });

  it('conta os testes, as tolerâncias e as novas', () => {
    const [trials, graces, fresh] = attentionCards(
      {
        trials: [
          {
            id: 'a',
            name: 'Lumi',
            timezone: 'America/Sao_Paulo',
            endsAt: endOf('2026-12-09'),
          },
          {
            id: 'b',
            name: 'Zen',
            timezone: 'America/Sao_Paulo',
            endsAt: endOf('2026-12-11'),
          },
        ],
        graces: [
          {
            id: 'c',
            name: 'Bella',
            timezone: 'America/Sao_Paulo',
            endsAt: endOf('2026-12-08'),
          },
        ],
        fresh: [
          {
            ...{ id: 'd', name: 'Nova Pele', createdByPlatform: false },
            timezone: 'America/Sao_Paulo',
            createdAt: '2026-12-08T11:40:00.000Z',
            trialEndsAt: endOf('2026-12-15'),
          },
        ],
      },
      NOW,
    );
    expect(trials).toMatchObject({
      tag: 'Até 11/12',
      title: '2 testes terminam em até 3 dias',
      text: 'Lumi termina amanhã. Um contato agora ajuda a converter.',
    });
    expect(graces).toMatchObject({
      tag: 'Hoje',
      title: '1 tolerância no fim',
      text: 'Bella (hoje) vai para somente leitura sem pagamento.',
    });
    expect(fresh).toMatchObject({
      tag: 'Hoje, 08:40',
      clinicId: 'd',
      text: 'Nova Pele, pelo cadastro do site. Em teste até 15/12.',
    });
  });

  it('acerta o dia do prazo num fuso mais atrasado', () => {
    // 23:59 de 09/12 no Acre já é 10/12 em Brasília.
    const [card] = attentionCards(
      {
        trials: [
          {
            id: 'a',
            name: 'Acre',
            timezone: 'America/Rio_Branco',
            endsAt: '2026-12-10T04:59:59.999Z',
          },
        ],
        ...{ graces: [], fresh: [] },
      },
      NOW,
    );
    expect(card.text).toContain('termina amanhã');
  });

  it('resume muitas clínicas novas', () => {
    const [card] = attentionCards(
      {
        ...{ trials: [], graces: [] },
        fresh: ['A', 'B', 'C', 'D', 'E'].map((name) => ({
          ...{ id: name, name, createdByPlatform: true, trialEndsAt: null },
          timezone: 'America/Sao_Paulo',
          createdAt: '2026-12-08T11:40:00.000Z',
        })),
      },
      NOW,
    );
    expect(card.text).toBe('A, B, C e mais 2 clínicas.');
    expect(card.clinicId).toBeUndefined();
  });
});

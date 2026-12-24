// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { clinicDetail, clinicMember } from '@/test/platform';
import { historyText } from './clinic-history';
import { clinicPeople, peopleSummary, personRole } from './clinic-people';
import {
  filtersToParams,
  hasFilters,
  NO_FILTERS,
  orderOf,
  readFilters,
  toQuery,
} from './clinics-filters';
import type { HistoryItem } from './clinics-api';
import { clinicPath, clinicsSearchPath } from './paths';
import { dayInText, shortPlatformDate } from './platform-days';
import { trialWindow } from './trial-extension';

const NOW = Date.parse('2026-12-08T12:15:00.000Z');

describe('os filtros da lista', () => {
  it('vão e voltam pelo endereço', () => {
    const query = 'situacao=TRIAL&ciclo=ANNUAL&busca=lumi&ordem=name.desc';
    const filters = readFilters(query);
    expect(filters).toEqual({
      ...{ situation: 'TRIAL', cycle: 'ANNUAL', search: 'lumi' },
      ...{ sort: 'name', dir: 'desc' },
    });
    expect(filtersToParams(filters)).toBe(query);
  });

  it('ignoram o que não existe', () => {
    const filters = readFilters('situacao=NADA&ciclo=X&ordem=senha.asc');
    expect(filters).toEqual({ ...NO_FILTERS, sort: 'action', dir: 'asc' });
    expect(filtersToParams(filters)).toBe('');
    expect(hasFilters(filters)).toBe(false);
  });

  it('viram o pedido, sem os vazios', () => {
    expect(
      toQuery(
        { ...NO_FILTERS, search: '  ana ', sort: 'name', dir: 'asc' },
        5000,
      ),
    ).toEqual({ search: 'ana', sort: 'name', dir: 'asc', limit: 1000 });
  });

  it('reconhecem as ordens prontas', () => {
    expect(orderOf({ sort: 'createdAt', dir: 'desc' })).toBe('newest');
    expect(orderOf({ sort: 'createdAt', dir: 'asc' })).toBe('table');
  });
});

describe('os endereços e os dias', () => {
  it('montam os endereços da área', () => {
    expect(clinicPath('a/b')).toBe('/plataforma/clinicas/a%2Fb');
    expect(clinicsSearchPath('ana & cia')).toContain('busca=ana+%26+cia');
  });

  it('dizem o dia de um jeito curto', () => {
    expect(dayInText('2026-12-08', '2026-12-08')).toBe('hoje');
    expect(dayInText('2026-12-09', '2026-12-08')).toBe('amanhã');
    expect(dayInText('2026-12-11', '2026-12-08')).toBe('em 11/12');
    expect(shortPlatformDate('2027-01-02T12:00:00.000Z', NOW)).toBe(
      '02/01/2027',
    );
  });
});

describe('trialWindow', () => {
  it('conta do último dia do teste que ainda corre', () => {
    const range = trialWindow(
      {
        timezone: 'America/Sao_Paulo',
        trialEndsAt: '2026-12-11T02:59:59.999Z',
      },
      NOW,
    );
    expect(range.currentEnd).toBe('2026-12-10');
    expect(range.endAfter(7)).toBe('2026-12-17');
    expect(range.min).toBe('2026-12-11');
    expect(range.max).toBe('2027-03-08');
  });

  it('conta de hoje quando o teste já acabou', () => {
    const range = trialWindow(
      {
        timezone: 'America/Sao_Paulo',
        trialEndsAt: '2026-12-02T02:59:59.999Z',
      },
      NOW,
    );
    expect(range.currentEnd).toBeNull();
    expect(range.endAfter(3)).toBe('2026-12-11');
  });
});

describe('a equipe de uma clínica', () => {
  it('põe os ativos, os convites e os desativados nessa ordem', () => {
    const invite = {
      ...{ id: 'i', name: 'Marina', email: 'm@exemplo.com' },
      ...{ role: 'PROFESSIONAL' as const, alsoAttends: false },
      ...{ takesSeat: true, sentAt: '', expiresAt: '', isExpired: false },
    };
    const people = clinicPeople({
      members: [
        clinicMember({ id: 'x', name: 'Saiu', isActive: false }),
        clinicMember({ id: 'r', name: 'Rita', role: 'RECEPTION' }),
        clinicMember(),
      ],
      invites: [invite],
    });
    expect(people.map(({ name }) => name)).toEqual([
      'Ana Lima',
      'Rita',
      'Marina',
      'Saiu',
    ]);
    expect(peopleSummary(people)).toBe(
      '4 pessoas: 2 ativas, 1 convite e 1 desativada.',
    );
    expect(peopleSummary([])).toBe('0 pessoas.');
    expect(personRole(people[0])).toBe('Dono(a) titular · também atende');
  });
});

describe('historyText', () => {
  const item = (changes: Partial<HistoryItem>): HistoryItem => ({
    ...clinicDetail().history[0],
    ...{ reason: null, details: {} },
    ...changes,
  });
  const titleOf = (changes: Partial<HistoryItem>) =>
    historyText(item(changes), 'America/Sao_Paulo').title;

  it('conta quem fez e por quê', () => {
    expect(
      historyText(clinicDetail().history[0], 'America/Sao_Paulo'),
    ).toMatchObject({
      title: 'Vagas: 3 → 4',
      detail:
        'Por Bruno Teixeira, da equipe da DaskClinic. Motivo: Pedido por chamado.',
    });
    expect(
      historyText(
        item({
          action: 'clinic.read_only',
          actorName: null,
          details: { because: 'TRIAL' },
        }),
        'America/Sao_Paulo',
      ).detail,
    ).toBe('Pelo sistema. O teste terminou sem pagamento.');
  });

  it('dá um título a cada evento', () => {
    const subject = { subjectName: 'Carla' };
    expect([
      titleOf({ action: 'clinic.created', details: { byPlatform: true } }),
      titleOf({
        action: 'clinic.trial_started',
        details: { trialEndsAt: '2026-12-15T02:59:59.999Z' },
      }),
      titleOf({ action: 'clinic.blocked', details: { kind: 'FRAUD' } }),
      titleOf({ action: 'clinic.unblocked' }),
      titleOf({
        action: 'clinic.trial_extended',
        details: {
          from: '2026-12-15T02:59:59.999Z',
          to: '2026-12-22T02:59:59.999Z',
        },
      }),
      titleOf({ action: 'clinic.price_changed', details: { from: 2, to: 3 } }),
      titleOf({ action: 'clinic.holder_invite_resent', ...subject }),
      titleOf({ action: 'clinic.holder_invite_updated', ...subject }),
      titleOf({ action: 'team.invite_declined', ...subject }),
      titleOf({ action: 'team.invite_requested', ...subject }),
      titleOf({ action: 'team.email_change_requested', ...subject }),
      titleOf({ action: 'account.email_changed', ...subject }),
      titleOf({ action: 'account.email_change_refused', ...subject }),
      titleOf({ action: 'team.two_factor_disabled', ...subject }),
      titleOf({ action: 'ownership.accepted', ...subject }),
      titleOf({ action: 'algo.novo' as HistoryItem['action'] }),
    ]).toEqual([
      'Clínica criada',
      'Teste grátis iniciado, até 14/12/2026',
      'Clínica bloqueada: fraude',
      'Clínica desbloqueada',
      'Teste estendido: 14/12/2026 → 21/12/2026',
      'Preço: Tabela 2 → Tabela 3',
      'Convite reenviado para Carla',
      'Convite corrigido, para Carla',
      'Convite recusado por Carla',
      'Convite novo pedido por Carla',
      'Troca do e-mail de acesso pedida, de Carla',
      'E-mail de acesso trocado, de Carla',
      'Troca do e-mail de acesso recusada por Carla',
      '2FA desligado, de Carla',
      'Titularidade passada para Carla',
      'Outra mudança na clínica',
    ]);
  });
});

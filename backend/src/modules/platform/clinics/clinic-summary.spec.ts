import {
  attentionOf,
  type ClinicRow,
  type ClinicSummary,
  matchesSearch,
  sortClinics,
  summarize,
  urgency,
} from './clinic-summary';

const NOW = new Date('2026-12-22T12:00:00Z');
const at = (iso: string) => new Date(iso);
/** O fim de um dia de dezembro, no relógio de São Paulo. */
const endOf = (day: number) =>
  at(`2026-12-${String(day + 1).padStart(2, '0')}T02:59:59.999Z`);

const item = (extra: Partial<ClinicSummary> = {}): ClinicSummary => ({
  ...{ id: extra.name ?? 'x', name: 'Clínica', type: null },
  timezone: 'America/Sao_Paulo',
  ...{ holder: null, holderInvite: null, situation: 'ACTIVE' },
  ...{ cycle: 'MONTHLY', monthlyCents: null, seats: 1, usedSeats: 0 },
  ...{ createdAt: at('2026-01-01T12:00:00Z'), createdByPlatform: false },
  ...{ lastActivityAt: null, trialEndsAt: null, graceEndsAt: null },
  ...{ readOnlySince: null, readOnlyBecause: null, blocked: null },
  ...{ canceledAt: null, purgeAt: null },
  ...extra,
});
const invite = (status: 'PENDING' | 'EXPIRED' | 'DECLINED') => ({
  ...{ id: 'i', name: 'Simone Barros', email: 'simone@exemplo.com', status },
  ...{ sentAt: NOW, expiresAt: NOW, newInviteRequestedAt: null },
  resendInSeconds: 0,
});
const names = (list: ClinicSummary[]) => list.map(({ name }) => name);

const plan = (extra: object = {}) => ({
  ...{ status: 'ACTIVE', cycle: 'MONTHLY', seats: 2, trialEndsAt: endOf(10) },
  ...{ pastDueSince: null, readOnlySince: null, cancelEffectiveAt: null },
  purgeAt: null,
  priceTable: {
    ...{ baseMonthlyCents: 7990, seatMonthlyCents: 2290 },
    ...{ semiannualDiscountPct: 10, annualDiscountPct: 25 },
  },
  ...extra,
});
const row = (subscription: object, extra: object = {}) =>
  ({
    ...{ id: 'c', name: 'Clínica', type: null, timezone: 'America/Sao_Paulo' },
    ...{ createdAt: NOW, createdById: null, blockedAt: null },
    ...{ blockedKind: null, blockedReason: null, blockedBy: null },
    ...{ members: [], invites: [], subscription: plan(subscription) },
    ...extra,
  }) as unknown as Parameters<typeof summarize>[0];
const show = (data: ClinicRow, withValues = true) =>
  summarize(data as Parameters<typeof summarize>[0], {
    ...{ now: NOW, withValues, resendInSeconds: () => 0 },
  });

describe('resumo de uma clínica', () => {
  it('mostra o valor só a quem pode ver', () => {
    expect(show(row({})).monthlyCents).toBe(10280);
    expect(show(row({}), false).monthlyCents).toBeNull();
  });

  it('a tolerância e a trava, com o motivo de cada uma', () => {
    const late = show(row({ status: 'PAST_DUE', pastDueSince: endOf(19) }));
    expect(late).toMatchObject({
      ...{ situation: 'PAST_DUE', readOnlySince: null },
    });
    expect(late.graceEndsAt).not.toBeNull();
    // Passou da hora, e a tarefa agendada ainda não gravou.
    expect(
      show(row({ status: 'TRIAL', trialEndsAt: endOf(20) })),
    ).toMatchObject({
      ...{ situation: 'READ_ONLY', readOnlyBecause: 'TRIAL' },
      ...{ readOnlySince: at('2026-12-21T03:00:00Z'), graceEndsAt: null },
    });
    expect(
      show(
        row({
          ...{ status: 'READ_ONLY', pastDueSince: endOf(1) },
          readOnlySince: endOf(9),
        }),
      ),
    ).toMatchObject({ readOnlyBecause: 'PAST_DUE', readOnlySince: endOf(9) });
  });

  it('cancelada e bloqueada trazem as datas delas', () => {
    const dates = { cancelEffectiveAt: endOf(1), purgeAt: endOf(29) };
    expect(show(row({ status: 'CANCELED', ...dates }))).toMatchObject({
      ...{ canceledAt: dates.cancelEffectiveAt, purgeAt: dates.purgeAt },
    });
    const blocked = { blockedAt: NOW, blockedKind: 'FRAUD' };
    expect(show(row({}, blocked)).blocked).toEqual({
      ...{ at: NOW, kind: 'FRAUD', reason: '', byName: '' },
    });
  });

  it('conta as vagas em uso e acha o último acesso', () => {
    const member = (extra: object) => ({
      ...{ role: 'PROFESSIONAL', alsoAttends: false, isHolder: false },
      ...{ isActive: true, lastAccessAt: null, user: {} },
      ...extra,
    });
    const guest = { status: 'PENDING', role: 'PROFESSIONAL' };
    expect(
      show(
        row(
          {},
          {
            members: [
              member({ lastAccessAt: endOf(3) }),
              member({ role: 'RECEPTION', lastAccessAt: endOf(5) }),
              member({ isActive: false }),
              member({ role: 'OWNER', alsoAttends: true }),
            ],
            invites: [
              { ...guest, expiresAt: endOf(29) },
              { ...guest, expiresAt: endOf(2) },
            ],
          },
        ),
      ),
    ).toMatchObject({ usedSeats: 3, lastActivityAt: endOf(5) });
  });

  it.each([
    ['PENDING', endOf(29), 'PENDING'],
    ['PENDING', endOf(2), 'EXPIRED'],
    ['CANCELED', endOf(29), 'DECLINED'],
  ])('o convite de titular %s (%p) vira %s', (status, expiresAt, expected) => {
    const theirs = { ...invite('PENDING'), status, expiresAt, role: 'OWNER' };
    expect(
      show(row({}, { invites: [{ ...theirs, becomesHolder: true }] }))
        .holderInvite?.status,
    ).toBe(expected);
  });
});

describe('a ordem e a busca', () => {
  const LIST = [
    item({ name: 'Zeta' }),
    item({ name: 'Nova', createdAt: NOW }),
    item({ name: 'Convite', holderInvite: invite('PENDING') }),
    item({ name: 'Recusado', holderInvite: invite('DECLINED') }),
    item({ name: 'Leitura', situation: 'READ_ONLY' }),
    item({ name: 'Teste3', situation: 'TRIAL', trialEndsAt: endOf(25) }),
    item({ name: 'Teste1', situation: 'TRIAL', trialEndsAt: endOf(23) }),
    item({ name: 'Tolerância', situation: 'PAST_DUE', graceEndsAt: endOf(22) }),
    item({ name: 'Bloqueada', situation: 'BLOCKED' }),
    item({ name: 'Teste7', situation: 'TRIAL', trialEndsAt: endOf(29) }),
    item({ name: 'Alfa' }),
  ];

  it('o que pede ação vem primeiro, e o prazo mais curto na frente', () => {
    expect(names(sortClinics(LIST, 'action', 'asc', NOW))).toEqual([
      ...['Tolerância', 'Teste1', 'Bloqueada'],
      ...['Teste3', 'Leitura', 'Recusado'],
      ...['Convite', 'Nova', 'Teste7', 'Alfa', 'Zeta'],
    ]);
    expect(urgency(item(), NOW)).toBe(4);
  });

  it('ordena por cada coluna, com quem não tem valor sempre no fim', () => {
    const list = [
      item({ name: 'B 10', seats: 3, situation: 'TRIAL', cycle: 'ANNUAL' }),
      item({ name: 'b 9', seats: 1, lastActivityAt: endOf(3) }),
      item({ name: 'Á', seats: 2, lastActivityAt: endOf(9), createdAt: NOW }),
    ];
    const by = (
      sort: Parameters<typeof sortClinics>[1],
      dir: 'asc' | 'desc' = 'asc',
    ) => names(sortClinics(list, sort, dir, NOW));
    expect(by('name')).toEqual(['Á', 'b 9', 'B 10']);
    expect(by('name', 'desc')).toEqual(['B 10', 'b 9', 'Á']);
    expect(by('seats', 'desc')).toEqual(['B 10', 'Á', 'b 9']);
    expect(by('situation')).toEqual(['Á', 'b 9', 'B 10']);
    expect(by('cycle')).toEqual(['B 10', 'Á', 'b 9']);
    expect(by('createdAt', 'desc')[0]).toBe('Á');
    expect(by('lastActivityAt')).toEqual(['b 9', 'Á', 'B 10']);
    expect(by('lastActivityAt', 'desc')).toEqual(['Á', 'b 9', 'B 10']);
  });

  it('busca sem acento, pela clínica e por quem é ou vai ser titular', () => {
    const vitta = item({
      name: 'Espaço Vitta',
      holderInvite: invite('PENDING'),
    });
    for (const text of ['espaco', ' VITTA ', 'barros', 'simone@']) {
      expect(matchesSearch(vitta, text)).toBe(true);
    }
    expect(matchesSearch(vitta, 'ana')).toBe(false);
    expect(matchesSearch(item(), 'clinica')).toBe(true);
  });

  it('"Para agir agora" traz só o que é de agora', () => {
    const { trials, graces, fresh } = attentionOf(LIST, NOW);
    expect(trials.map(({ name }) => name)).toEqual(['Teste1', 'Teste3']);
    expect(graces.map(({ name }) => name)).toEqual(['Tolerância']);
    expect(fresh.map(({ name }) => name)).toEqual(['Nova']);
  });
});

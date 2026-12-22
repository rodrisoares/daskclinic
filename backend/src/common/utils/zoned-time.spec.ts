import { shortDateTime, zonedToUtc } from './zoned-time';

describe('data e hora no fuso da clínica', () => {
  it.each([
    ['2026-12-22T09:00', 'America/Sao_Paulo', '2026-12-22T12:00:00.000Z'],
    ['2026-12-22T09:00', 'America/Manaus', '2026-12-22T13:00:00.000Z'],
    ['2026-12-22T00:00', 'America/Noronha', '2026-12-22T02:00:00.000Z'],
    // Com horário de verão, antes e depois da mudança do dia 08/03/2026.
    ['2026-03-08T01:30', 'America/New_York', '2026-03-08T06:30:00.000Z'],
    ['2026-03-08T03:30', 'America/New_York', '2026-03-08T07:30:00.000Z'],
  ])('%s em %s é %s', (local, zone, expected) => {
    expect(zonedToUtc(local, zone)?.toISOString()).toBe(expected);
  });

  it.each(['2026-02-30T09:00', '2026-12-22T24:00', 'amanhã'])(
    'recusa %s',
    (local) => {
      expect(zonedToUtc(local, 'America/Sao_Paulo')).toBeNull();
    },
  );

  it('escreve o dia, o mês e a hora do fuso', () => {
    const date = new Date('2026-12-22T02:02:00Z');
    expect(shortDateTime(date, 'America/Sao_Paulo')).toBe('21/12, 23:02');
    expect(shortDateTime(date, 'UTC')).toBe('22/12, 02:02');
  });
});

// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  dayTitle,
  returnText,
  sinceText,
  snoozeDays,
  snoozeOptions,
  snoozeProblem,
  timeZoneName,
} from './notification-times';

const SP = 'America/Sao_Paulo';
// Terça, 08/12/2026, 09:20 em Brasília.
const NOW = Date.parse('2026-12-08T12:20:00Z');

describe('quando chegou', () => {
  it.each([
    ['2026-12-08T12:20:10Z', 'há 1 min'],
    ['2026-12-08T12:18:00Z', 'há 2 min'],
    ['2026-12-08T11:21:00Z', 'há 59 min'],
    ['2026-12-08T10:02:00Z', 'hoje, 07:02'],
    ['2026-12-07T22:05:00Z', 'ontem, 19:05'],
    ['2026-12-05T01:10:00Z', '04/12, 22:10'],
    ['2025-12-04T13:12:00Z', '04/12/2025, 10:12'],
  ])('%s: %s', (at, text) => {
    expect(sinceText(at, NOW, SP)).toBe(text);
  });

  it('o dia é o da clínica', () => {
    // 23:30 de segunda em Manaus, já terça em Brasília.
    expect(sinceText('2026-12-08T03:30:00Z', NOW, SP)).toBe('hoje, 00:30');
    expect(sinceText('2026-12-08T03:30:00Z', NOW, 'America/Manaus')).toBe(
      'ontem, 23:30',
    );
  });

  it.each([
    ['2026-12-08', 'Hoje'],
    ['2026-12-07', 'Ontem'],
    ['2026-12-04', 'Sexta, 04/12'],
    ['2025-12-06', 'Sábado, 06/12/2025'],
  ])('o título do dia %s é %s', (day, title) => {
    expect(dayTitle(day, NOW, SP)).toBe(title);
  });
});

describe('adiar', () => {
  it('as opções prontas dizem a hora certa', () => {
    expect(snoozeOptions(NOW, SP)).toEqual([
      {
        label: 'Daqui a 1 hora',
        detail: 'Hoje, às 10:20',
        until: '2026-12-08T10:20',
      },
      {
        label: 'Amanhã às 9h',
        detail: 'Quarta, 09/12, às 09:00',
        until: '2026-12-09T09:00',
      },
    ]);
  });

  it('às 23:30, daqui a 1 hora já é amanhã, até na virada do ano', () => {
    const late = Date.parse('2027-01-01T02:30:00Z');
    expect(snoozeOptions(late, SP)[0]).toMatchObject({
      detail: 'Amanhã, às 00:30',
      until: '2027-01-01T00:30',
    });
  });

  it.each([
    ['2026-12-08T10:20', 'hoje, às 10:20'],
    ['2026-12-09T09:00', 'amanhã, às 09:00'],
    ['2026-12-12T14:00', 'sábado, 12/12, às 14:00'],
    ['2027-01-04T08:00', 'segunda, 04/01/2027, às 08:00'],
  ])('%s volta %s', (clock, text) => {
    expect(returnText(clock, '2026-12-08')).toBe(text);
  });

  it.each([
    ['', '10:00', 'Escolha a data e a hora.'],
    ['2026-12-08', '', 'Escolha a data e a hora.'],
    [
      '2026-12-08',
      '09:24',
      'Escolha um horário a pelo menos 5 minutos de agora.',
    ],
    ['2026-12-08', '09:25', null],
    ['2027-03-08', '09:20', null],
    [
      '2027-03-08',
      '09:21',
      'O adiamento vai até 90 dias: escolha até 08/03/2027, 09:20.',
    ],
  ])('%s %s: %s', (date, time, problem) => {
    expect(snoozeProblem({ date, time }, NOW, SP)).toBe(problem);
  });

  it('o calendário vai de hoje a 90 dias', () => {
    expect(snoozeDays(NOW, SP)).toEqual({
      min: '2026-12-08',
      max: '2027-03-08',
    });
  });

  it('diz o fuso como as pessoas o chamam', () => {
    expect(timeZoneName(SP)).toBe('Horário de Brasília');
    expect(timeZoneName('America/Manaus')).toBe('Horário do Amazonas');
  });
});

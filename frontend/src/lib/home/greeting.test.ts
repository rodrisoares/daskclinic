// @vitest-environment node
import { expect, it } from 'vitest';
import { greetingAt, monthName, todayText } from './greeting';

const SP = 'America/Sao_Paulo';

it.each([
  ['04:59', 'Boa noite'],
  ['05:00', 'Bom dia'],
  ['11:59', 'Bom dia'],
  ['12:00', 'Boa tarde'],
  ['17:59', 'Boa tarde'],
  ['18:00', 'Boa noite'],
  ['00:00', 'Boa noite'],
])('às %s: %s', (clock, text) => {
  expect(greetingAt(Date.parse(`2026-12-08T${clock}:00-03:00`), SP)).toBe(text);
});

it('segue o fuso da clínica', () => {
  const now = Date.parse('2027-01-01T02:30:00Z');
  expect([todayText(now, SP), monthName(now, SP)]).toEqual([
    'Quinta, 31 de dezembro de 2026',
    'dezembro',
  ]);
  expect(todayText(now, 'Europe/Lisbon', false)).toBe('Sexta, 1 de janeiro');
  const noon = Date.parse('2026-12-08T14:30:00Z');
  expect([greetingAt(noon, SP), greetingAt(noon, 'America/Noronha')]).toEqual([
    'Bom dia',
    'Boa tarde',
  ]);
});

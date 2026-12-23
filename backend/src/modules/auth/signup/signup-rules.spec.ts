import { freeSlug, RESERVED_SLUGS, slugOf } from './clinic-slug';
import { isDisposableEmail } from './disposable-email';
import { trialEnd } from './trial';

describe('o nome no link', () => {
  it.each([
    ['Clínica Modelo', 'clinica-modelo'],
    ['  Estética & Saúde  da Ana! ', 'estetica-saude-da-ana'],
    ['美容', 'clinica'],
    ['a'.repeat(120), 'a'.repeat(70)],
    [`${'a'.repeat(69)} b`, 'a'.repeat(69)],
  ])('%s vira %s', (name, slug) => {
    expect(slugOf(name)).toBe(slug);
  });

  it('repetido ou reservado, ganha o primeiro número livre', () => {
    expect(freeSlug('ana', new Set())).toBe('ana');
    expect(freeSlug('ana', new Set(['ana', 'ana-2', 'ana-4']))).toBe('ana-3');
    expect(freeSlug('ana', new Set(['ana-maria']))).toBe('ana');
    expect(freeSlug('entrar', new Set())).toBe('entrar-2');
    expect(RESERVED_SLUGS.has('cadastro')).toBe(true);
  });
});

it.each([
  ['ana@mailinator.com', true],
  ['ana@caixa.mailinator.com', true],
  ['ana@gmail.com', false],
  ['ana@naomailinator.com.br', false],
])('%s é temporário: %s', (email, expected) => {
  expect(isDisposableEmail(email)).toBe(expected);
});

it.each([
  ['2026-12-08T13:00:00Z', 'America/Sao_Paulo', '2026-12-16T02:59:59.999Z'],
  // 23h30 em São Paulo ainda é o dia 8.
  ['2026-12-09T02:30:00Z', 'America/Sao_Paulo', '2026-12-16T02:59:59.999Z'],
  ['2026-12-09T03:00:00Z', 'America/Sao_Paulo', '2026-12-17T02:59:59.999Z'],
  ['2026-12-28T12:00:00Z', 'America/Manaus', '2027-01-05T03:59:59.999Z'],
])('o teste que começa em %s (%s) acaba em %s', (start, zone, end) => {
  expect(trialEnd(new Date(start), zone).toISOString()).toBe(end);
});

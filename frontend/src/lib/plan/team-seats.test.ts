// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  insideText,
  maxProfessionals,
  outsideText,
  teamSeats,
  withOwner,
} from './team-seats';

const team = (
  ownerSees: boolean,
  professionals: number,
  receptionists = 0,
) => ({ ownerSees, professionals, receptionists });

describe('vagas da equipe', () => {
  it.each([
    [true, 2, 3],
    [false, 2, 2],
    [true, 0, 1],
    [false, 0, 1],
  ])('dono(a) atende: %s, com %i profissionais', (sees, count, seats) => {
    expect(teamSeats(team(sees, count, 50))).toBe(seats);
  });

  it('o total não passa de 999, nem quando quem é dono(a) passa a atender', () => {
    expect([maxProfessionals(true), maxProfessionals(false)]).toEqual([
      998, 999,
    ]);
    expect(teamSeats(withOwner(team(false, 999), true))).toBe(999);
    expect(withOwner(team(false, 5, 2), true)).toEqual(team(true, 5, 2));
  });

  it('diz quem ocupa vaga', () => {
    expect(insideText(team(true, 2))).toBe(
      'Ocupam vaga: dono(a) que atende e 2 profissionais. No total, 3 vagas.',
    );
    expect(insideText(team(false, 1))).toBe(
      'Ocupa vaga: 1 profissional. No total, 1 vaga.',
    );
    expect(insideText(team(false, 0))).toMatch(/^Ninguém da equipe tem agenda/);
  });

  it('diz quem fica de fora', () => {
    expect(outsideText(team(false, 2, 1))).toBe(
      'Fora das vagas: 1 recepcionista e dono(a) que não atende. O preço não muda.',
    );
    expect(outsideText(team(true, 2))).toMatch(/^Ninguém fora das vagas/);
  });
});

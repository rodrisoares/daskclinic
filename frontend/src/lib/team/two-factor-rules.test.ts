// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { teamView } from '@/test/team';
import { peopleOf } from './people';
import {
  mandatoryText,
  requiredSummary,
  requireTexts,
} from './two-factor-rules';

const rule = (role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL') => ({
  role,
  since: '2026-12-08T11:15:00.000Z',
  byName: 'Ana Lima',
});

describe('regras do 2FA exigido', () => {
  it('conta só quem está ativo, sem o 2FA e num papel exigido', () => {
    const people = peopleOf(teamView());
    expect(requiredSummary(people, [])).toBe(
      'opcional; recomendado para donos',
    );
    expect(requiredSummary(people, [rule('PROFESSIONAL')])).toBe(
      'exigido para os profissionais',
    );
    expect(requiredSummary(people, [rule('RECEPTION')])).toBe(
      'exigido para a recepção; falta 1 pessoa',
    );
    expect(requiredSummary(people, [rule('RECEPTION'), rule('OWNER')])).toBe(
      'exigido para os donos e a recepção; faltam 3 pessoas',
    );
  });

  it('concorda com quantas pessoas faltam', () => {
    const on = (names: string[]) =>
      requireTexts('OWNER', true, names, 'Instituto Aurora');
    expect(on([]).summary).toBe('Você vai exigir o 2FA para os donos.');
    expect(on(['Ana']).summary).toContain('Ana configura no');
    expect(on(['Ana', 'Rui']).summary).toContain('Ana e Rui configuram no');
    expect(on([]).intro).toContain('entrar em Instituto Aurora.');
    expect(requireTexts('OWNER', false, ['Ana', 'Rui'], 'x').effects[1]).toBe(
      'Ana e Rui não precisam mais configurar no próximo login.',
    );
  });

  it('diz qual clínica não deixa desligar', () => {
    expect(mandatoryText(['Clínica Modelo'])).toMatch(
      /^A Clínica Modelo exige .* Enquanto exigir,/,
    );
    expect(mandatoryText(['Clínica A', 'Instituto B'])).toMatch(
      /^Clínica A e Instituto B exigem .* Enquanto exigirem,/,
    );
  });
});

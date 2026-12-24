// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  acceptanceClinics,
  documentVersion,
  documentViews,
} from '@/test/platform';
import {
  acceptancePeople,
  currentOf,
  documentNumbers,
  markNewSections,
  missingText,
  nextVersionOf,
  percent,
  progressOf,
  publishEffects,
  scheduledOf,
  versionAcceptances,
  versionStatus,
} from './document-texts';

const NOW = Date.parse('2026-12-08T12:15:00.000Z');
const [terms, , contract, link] = documentViews();

describe('as versões', () => {
  it('acha a em vigor, a agendada e a próxima', () => {
    expect(currentOf(contract)?.id).toBe('contrato-1');
    expect(scheduledOf(contract)?.id).toBe('contrato-2');
    expect(nextVersionOf(contract)).toBe(3);
    expect(nextVersionOf({ ...terms, versions: [] })).toBe(1);
  });

  it('dá nome à situação', () => {
    expect(versionStatus(documentVersion(), NOW).label).toBe(
      'Em vigor desde hoje',
    );
    expect(versionStatus(terms.versions[1], NOW).label).toBe('Substituída');
    expect(versionStatus(contract.versions[0], NOW).label).toBe('Agendada');
  });

  it('conta os aceites de cada uma', () => {
    expect(versionAcceptances(terms, terms.versions[0])).toEqual({
      value: '2 de 4 pessoas',
      detail: '50% das pessoas',
    });
    expect(versionAcceptances(terms, terms.versions[1]).value).toBe(
      '2 pessoas',
    );
    expect(versionAcceptances(contract, contract.versions[1]).value).toBe(
      '3 de 3 titulares',
    );
    expect(versionAcceptances(contract, contract.versions[0]).value).toMatch(
      /^Começa em/,
    );
    expect(versionAcceptances(link, link.versions[0]).value).toBe('Em breve');
  });

  it('resume cada documento em números', () => {
    const labels = (view: typeof terms) =>
      documentNumbers(view, NOW).map(({ label }) => label);
    expect(labels(terms)).toEqual([
      'Em vigor',
      'Aceitaram a v2',
      'Faltam aceitar',
      'Clínicas com todos',
    ]);
    expect(labels(contract)).toEqual([
      'Em vigor',
      'Agendada',
      'Aceitaram a v1',
      'Quem fica travado',
    ]);
    expect(labels(link)).toHaveLength(3);
    expect(documentNumbers({ ...terms, versions: [] }, NOW)[0].value).toBe(
      'Nenhuma',
    );
  });

  it('não arredonda para 100% enquanto falta alguém', () => {
    expect(percent(999, 1000)).toBe(99);
    expect(percent(0, 0)).toBe(0);
  });

  it('avisa o que acontece, conforme quem aceita', () => {
    expect(publishEffects(terms, 3, '2027-01-04')[0]).toBe(
      'Em 04/01/2027, as 4 pessoas das clínicas veem "Os termos mudaram" no próximo acesso, com o resumo. Só segue quem aceitar.',
    );
    expect(publishEffects(contract, 3, '')[0]).toContain('a data escolhida');
    expect(publishEffects(link, 2, '2027-01-04')[0]).toContain('pacientes');
  });
});

describe('markNewSections', () => {
  it('marca só o que mudou, sem contar espaços', () => {
    const marks = markNewSections(
      '## A\n\num  dois\n\n## B\n\nnovo\n\n## C\n\nx',
      '## A\n\num dois\n\n## B\n\nvelho',
    );
    expect(marks.map(({ title, isNew }) => [title, isNew])).toEqual([
      ['A', false],
      ['B', true],
      ['C', true],
    ]);
  });

  it('não marca nada na primeira versão', () => {
    expect(markNewSections('## A\n\nx', null)[0].isNew).toBe(false);
  });
});

describe('os aceites', () => {
  const clinics = acceptanceClinics();

  it('separa as clínicas pelo que falta', () => {
    expect(clinics.map(progressOf)).toEqual(['ALL', 'PARTIAL', 'NONE']);
    expect(clinics.map(missingText)).toEqual([
      'Ninguém falta.',
      'Falta Paulo.',
      'Falta Cris.',
    ]);
  });

  it('resume quando falta muita gente', () => {
    const many = {
      ...clinics[2],
      people: ['A', 'B', 'C', 'D', 'E'].map((name) => ({
        ...clinics[2].people[0],
        ...{ userId: name, name },
      })),
    };
    expect(missingText(many)).toBe('Faltam A, B e mais 3.');
  });

  it('conta cada pessoa uma vez, com as clínicas juntas', () => {
    expect(
      acceptancePeople(clinics).map(({ name, clinics: of }) => [name, of]),
    ).toEqual([
      ['Ana Lima', 'Clínica Jardins e Clínica Modelo'],
      ['Paulo Reis', 'Clínica Modelo'],
      ['Cris Dutra', 'Studio Glow'],
    ]);
  });
});

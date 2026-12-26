// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { minorRow, patientRow, quickRow } from '@/test/patients';
import { NO_FILTERS, orderText, toQuery } from './patient-filters';
import {
  allergiesText,
  chipsOf,
  entryText,
  guardianText,
  missingText,
  patientsText,
  sinceText,
  sublineOf,
  tagNames,
} from './patient-texts';

const ZONE = 'America/Sao_Paulo';
const chips = (row: ReturnType<typeof patientRow>) =>
  chipsOf(row).map(({ text }) => text);

describe('textos de um paciente', () => {
  it('as etiquetas do que pede atenção', () => {
    expect(chips(patientRow())).toEqual([]);
    expect(chips(quickRow({ isActive: false }))).toEqual([
      ...['Inativo', 'Cadastro incompleto', 'Possível duplicado'],
    ]);
    expect(chips(minorRow())).toEqual(['Menor · 16 anos', 'Aniversário 11/12']);
  });

  it('as alergias, sem o "Nenhuma conhecida" e sem o que está oculto', () => {
    expect(
      allergiesText({
        allergies: ['LATEX', 'IODINE'],
        otherAllergies: 'níquel',
      }),
    ).toBe('látex, iodo e níquel');
    expect(allergiesText(minorRow().health)).toBe('');
    expect(allergiesText(null)).toBe('');
  });

  it('a linha embaixo do nome', () => {
    expect(sublineOf(patientRow(), ZONE)).toBe('');
    expect(sublineOf(minorRow(), ZONE)).toBe('Responsável: Renata Dias (mãe)');
    expect(
      sublineOf(patientRow({ guardianOf: ['Manuela', 'Léo'] }), ZONE),
    ).toBe('Responsável por Manuela e Léo');
    expect(sublineOf(quickRow(), ZONE)).toBe(
      'Cadastro rápido por Fernanda Lopes em 02/12',
    );
    expect(
      sublineOf(
        patientRow({ referredBy: { patientId: null, name: 'Joana' } }),
        ZONE,
      ),
    ).toBe('Indicação de Joana');
  });

  it('como entrou, com o dia no fuso da clínica', () => {
    const at = { createdAt: '2026-12-03T01:00:00.000Z', createdBy: null };
    expect(
      entryText(patientRow({ ...at, origin: 'ONLINE_BOOKING' }), ZONE),
    ).toBe('Agendamento online em 02/12');
    expect(entryText(patientRow(at), 'UTC')).toBe('Cadastro completo em 03/12');
  });

  it('o que falta, o responsável, desde quando e quantos', () => {
    expect(missingText(['CPF', 'BIRTH_DATE', 'GUARDIAN'])).toBe(
      'CPF, data de nascimento e dados do responsável legal',
    );
    expect(
      guardianText({
        ...{ name: 'Rui', relationship: 'OTHER', patientId: null },
      }),
    ).toBe('Rui');
    expect(sinceText('2024-04-01T01:00:00.000Z', ZONE)).toBe(
      'paciente desde mar/2024',
    );
    expect([patientsText(1), patientsText(0)]).toEqual([
      ...['1 paciente', '0 pacientes'],
    ]);
    expect(tagNames(patientRow({ noPromotions: true }))).toEqual([
      ...['VIP', 'Não quer promoções'],
    ]);
  });
});

describe('filtros', () => {
  it('manda só o que está ligado', () => {
    expect(toQuery(NO_FILTERS)).toEqual({
      ...{ situation: 'ACTIVE', sort: 'name', direction: 'asc', page: 1 },
    });
    expect(
      toQuery({
        ...{ ...NO_FILTERS, search: ' Ana ', incomplete: true },
        ...{ birthdays: true, origin: 'GOOGLE', tag: 'vip', page: 2 },
        sort: { column: 'age', direction: 'desc' },
      }),
    ).toEqual({
      ...{ search: 'Ana', situation: 'ACTIVE', incomplete: true },
      ...{ birthdays: true, origin: 'GOOGLE', tagId: 'vip' },
      ...{ sort: 'age', direction: 'desc', page: 2 },
    });
    expect(toQuery({ ...NO_FILTERS, tag: 'no-promotions' })).toMatchObject({
      noPromotions: true,
    });
  });

  it('a coluna sem dados fica na ordem do nome', () => {
    const sort = { column: 'balance', direction: 'desc' } as const;
    expect(toQuery({ ...NO_FILTERS, sort })).toMatchObject({
      ...{ sort: 'name', direction: 'asc' },
    });
    expect(orderText({ column: 'cpf', direction: 'desc' })).toBe(
      'Ordem: CPF, decrescente',
    );
  });
});

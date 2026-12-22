import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PERMISSION_KEYS,
  PERMISSIONS,
  type PermissionLevel,
  type PermissionRow,
} from './permission-catalog';
import { permissionsOf, reaches } from './permissions';

const rows: PermissionRow[] = Object.values(PERMISSIONS);

/** As linhas da matriz da especificação: ação, dono, recepção, profissional. */
function matrix(): string[][] {
  const doc = readFileSync(
    resolve(__dirname, '../../../../docs/especificacao.md'),
    'utf8',
  );
  const section = doc
    .split('### 3.3 Matriz de permissões')[1]
    .split('\n---')[0];
  return section
    .split(/\r?\n/)
    .filter((line) => /^\| (?!Ação)/.test(line))
    .map((line) =>
      line
        .replaceAll('**', '')
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    );
}

/** O nível que o texto da recepção ou da profissional diz. */
function levelIn(cell: string): PermissionLevel {
  if (/^(Não; vê|Só consulta)/.test(cell)) return 'VIEW';
  if (/^(Não|Nunca)/.test(cell)) return 'NONE';
  if (/^Pede ao dono/.test(cell)) return 'ASK';
  if (/^(Até o limite|Sim, sem ver|Caixa do dia)/.test(cell)) return 'LIMITED';
  if (/^(Só|Dos próprios|Das|Dos pacientes|Os próprios|As próprias)/.test(cell))
    return 'OWN';
  return 'ALL';
}

describe('matriz de permissões', () => {
  it('é a da especificação, linha a linha', () => {
    const doc = matrix();
    expect(doc).toHaveLength(59);
    const simple = (text: string) => text.replace(/ \([^)]*\)/g, '');
    expect(
      rows.map((row) => [
        simple(row.label).slice(0, 25),
        row.reception.level,
        row.professional.level,
      ]),
    ).toEqual(
      doc.map(([label, , reception, professional]) => [
        simple(label).slice(0, 25),
        levelIn(reception),
        levelIn(professional),
      ]),
    );
  });

  it('o nível do papel está entre os que o dono pode dar, e a linha fixa não tem opções', () => {
    for (const { label, reception, professional } of rows) {
      for (const { level, levels, fixed } of [reception, professional]) {
        expect([
          label,
          fixed ? levels.length === 0 : levels.includes(level),
        ]).toEqual([label, true]);
      }
    }
  });
});

describe('permissionsOf', () => {
  const owner = { role: 'OWNER', isHolder: false, alsoAttends: false } as const;

  it('tem todas as chaves, pelo papel', () => {
    const reception = permissionsOf({ ...owner, role: 'RECEPTION' });
    expect(Object.keys(reception)).toEqual(PERMISSION_KEYS);
    expect(reception).toMatchObject({
      'agenda.view': 'ALL',
      'patients.view-record': 'NONE',
      'finance.discount': 'LIMITED',
    });
    expect(permissionsOf({ ...owner, role: 'PROFESSIONAL' })).toMatchObject({
      'agenda.view': 'OWN',
      'finance.charge': 'NONE',
    });
  });

  it('o que é só do titular', () => {
    expect(permissionsOf(owner)).toMatchObject({
      'clinic.transfer-ownership': 'NONE',
      'clinic.subscription': 'VIEW',
      'clinic.users': 'LIMITED',
    });
    expect(permissionsOf({ ...owner, isHolder: true })).toMatchObject({
      'clinic.transfer-ownership': 'ALL',
      'clinic.subscription': 'ALL',
      'clinic.users': 'ALL',
    });
  });

  it('o dono só atende com o "Eu também atendo"', () => {
    expect(permissionsOf(owner)['patients.write-record']).toBe('NONE');
    expect(
      permissionsOf({ ...owner, alsoAttends: true })['patients.write-record'],
    ).toBe('ALL');
  });
});

it('reaches compara os níveis', () => {
  expect(reaches('ALL', 'OWN')).toBe(true);
  expect(reaches('OWN', 'OWN')).toBe(true);
  expect(reaches('VIEW', 'OWN')).toBe(false);
  expect(reaches('ASK', 'OWN')).toBe(false);
});

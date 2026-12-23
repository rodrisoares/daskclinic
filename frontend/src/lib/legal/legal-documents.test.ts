// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  effectiveDate,
  isLegalPath,
  parseSections,
  sinceEffective,
} from './legal-documents';

describe('datas das versões', () => {
  it('contam pelo horário de Brasília', () => {
    // Meia-noite de 22/12 em Brasília, e o último minuto do dia 21.
    expect(effectiveDate('2026-12-22T03:00:00.000Z')).toBe('22/12/2026');
    expect(effectiveDate('2026-12-22T02:59:00.000Z')).toBe('21/12/2026');
  });

  it('"hoje" só no próprio dia', () => {
    const at = '2026-12-22T03:00:00.000Z';
    expect(sinceEffective(at, Date.parse('2026-12-23T02:00:00Z'))).toBe(
      'vale desde hoje, 22/12/2026',
    );
    expect(sinceEffective(at, Date.parse('2026-12-23T03:00:00Z'))).toBe(
      'vale desde 22/12/2026',
    );
  });
});

describe('texto em seções', () => {
  it('separa os títulos e os parágrafos', () => {
    expect(
      parseSections('Abertura.\n\n## Um\n\nA\r\n\r\nB\n\n\n## Dois\nC\n'),
    ).toEqual([
      { title: null, paragraphs: ['Abertura.'] },
      { title: 'Um', paragraphs: ['A', 'B'] },
      { title: 'Dois', paragraphs: ['C'] },
    ]);
    expect(parseSections('  ')).toEqual([]);
  });
});

it('reconhece as páginas dos documentos', () => {
  expect(isLegalPath('/termos-de-uso')).toBe(true);
  expect(isLegalPath('/entrar')).toBe(false);
});

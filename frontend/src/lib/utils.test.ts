// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('junta as classes e ignora os valores vazios ou falsos', () => {
    const hidden = false;

    expect(cn('flex', hidden && 'hidden', undefined, null, '', 'gap-2')).toBe(
      'flex gap-2',
    );
  });

  it('aceita objetos de classes condicionais', () => {
    expect(cn('p-2', { 'font-bold': true, italic: false })).toBe(
      'p-2 font-bold',
    );
  });

  it('em classes do Tailwind que conflitam, fica a última', () => {
    expect(cn('p-2 text-sm', 'p-4')).toBe('text-sm p-4');
    expect(cn('bg-primary', 'bg-destructive')).toBe('bg-destructive');
  });
});

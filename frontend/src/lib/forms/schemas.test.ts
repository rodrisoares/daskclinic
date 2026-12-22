// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import {
  cep,
  cnpj,
  cpf,
  email,
  MAX_CENTS,
  money,
  optionalText,
  phone,
  requiredText,
  typedDate,
} from './schemas';

/** O valor que sai, ou a primeira mensagem de erro. */
function run(schema: z.ZodType, value: unknown): unknown {
  const result = schema.safeParse(value);
  return result.success
    ? result.data
    : { erro: result.error.issues[0].message };
}

const FIELDS = { cpf, cnpj, phone, cep, typedDate, email };

describe.each(Object.entries(FIELDS))('%s', (_name, build) => {
  it('vazio: obrigatório reclama, opcional sai como null', () => {
    expect(run(build('Preencha.'), '  ')).toEqual({ erro: 'Preencha.' });
    expect(run(build(), '')).toBeNull();
  });

  it('errado reclama mesmo sendo opcional, com uma mensagem só', () => {
    const result = build().safeParse('9');
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0].message).toMatch(/inválid/);
  });
});

describe('o que sai para a API', () => {
  it.each([
    [cpf(), '529.982.247-25', '52998224725'],
    [cnpj(), '12.ABC.345/01DE-35', '12ABC34501DE35'],
    [phone(), '(11) 98888-1234', '11988881234'],
    [phone(), '(11) 3333-4444', '1133334444'],
    [cep(), '01310-100', '01310100'],
    [typedDate(), '05/03/1990', '1990-03-05'],
    [email(), ' Ana.Lima@Exemplo.com ', 'ana.lima@exemplo.com'],
    [requiredText('x'), '  Ana  ', 'Ana'],
    [optionalText(), '   ', ''],
    [money(), 1050, 1050],
    [money(), null, null],
  ])('caso %#', (schema, value, expected) => {
    expect(run(schema, value)).toBe(expected);
  });
});

describe('o que é recusado', () => {
  it.each([
    [phone(), '(11) 88888-1234'],
    [phone(), '(01) 98888-1234'],
    [phone(), '(11) 9888-1234'],
    [typedDate(), '31/02/2000'],
    [typedDate(), '05/03/1090'],
    [email(), 'ana@'],
  ])('caso %#', (schema, value) => {
    expect(run(schema, value)).toHaveProperty('erro');
  });

  it('texto vazio e longo demais', () => {
    expect(run(requiredText('Digite o nome.'), '   ')).toEqual({
      erro: 'Digite o nome.',
    });
    expect(run(optionalText(3), 'abcd')).toEqual({
      erro: 'Use até 3 caracteres.',
    });
  });

  it('dinheiro vazio, zerado e maior que a coluna do banco', () => {
    expect(run(money('Digite o valor.'), null)).toEqual({
      erro: 'Digite o valor.',
    });
    expect(run(money(undefined, { min: 1 }), 0)).toEqual({
      erro: 'O valor precisa ser maior que zero.',
    });
    expect(run(money(undefined, { min: 100 }), 5)).toEqual({
      erro: 'Valor muito baixo.',
    });
    expect(run(money(), MAX_CENTS)).toBe(MAX_CENTS);
    expect(run(money(), MAX_CENTS + 1)).toEqual({ erro: 'Valor muito alto.' });
  });
});

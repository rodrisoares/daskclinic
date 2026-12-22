// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isCnpj, isCpf } from './documents';
import { applyMask, caretAfterMask, removeMask } from './masks';
import type { MaskName } from './masks';

describe('applyMask', () => {
  it.each<[MaskName, string, string]>([
    ['cpf', '529', '529'],
    ['cpf', '5299', '529.9'],
    ['cpf', '52998224725', '529.982.247-25'],
    ['cpf', '529982247259999', '529.982.247-25'],
    ['cnpj', '12abc34501de35', '12.ABC.345/01DE-35'],
    ['phone', '1133334444', '(11) 3333-4444'],
    ['phone', '11988881234', '(11) 98888-1234'],
    ['phone', '+55 11 98888-1234', '(11) 98888-1234'],
    ['phone', '5511988881234', '(11) 98888-1234'],
    ['phone', '+55 11 3333-4444', '(11) 3333-4444'],
    // 55 também é o DDD de Santa Maria: um número a mais não tira o DDD.
    ['phone', '559999912345', '(55) 99999-1234'],
    ['cep', '01310100', '01310-100'],
    ['date', '05031990', '05/03/1990'],
    ['cpf', '', ''],
    ['cpf', 'abc', ''],
  ])('%s: "%s" vira "%s"', (mask, text, expected) => {
    expect(applyMask(mask, text)).toBe(expected);
  });
});

it('removeMask devolve só o valor, no tamanho certo', () => {
  expect(removeMask('cpf', '529.982.247-25')).toBe('52998224725');
  expect(removeMask('phone', '(11) 98888-12349')).toBe('11988881234');
  expect(removeMask('cnpj', '12.abc.345/01de-35')).toBe('12ABC34501DE35');
});

describe('caretAfterMask', () => {
  it('no fim, acompanha a digitação', () => {
    expect(caretAfterMask('cpf', '529.9', '5299')).toBe(5);
  });

  it('no meio, fica depois dos mesmos números', () => {
    expect(caretAfterMask('cpf', '529.822.472-5', '529.')).toBe(3);
    expect(caretAfterMask('phone', '(11) 98888-1234', '(1')).toBe(2);
  });

  it('no começo, fica no começo', () => {
    expect(caretAfterMask('cpf', '529', '')).toBe(0);
  });
});

describe('CPF e CNPJ', () => {
  it.each(['529.982.247-25', '52998224725', '111.444.777-35'])(
    'CPF %s vale',
    (cpf) => {
      expect(isCpf(cpf)).toBe(true);
    },
  );

  it.each(['529.982.247-24', '529.982.247-35', '111.111.111-11', '529', ''])(
    'CPF "%s" não vale',
    (cpf) => {
      expect(isCpf(cpf)).toBe(false);
    },
  );

  it.each(['11.222.333/0001-81', '11222333000181', '12.ABC.345/01DE-35'])(
    'CNPJ %s vale',
    (cnpj) => {
      expect(isCnpj(cnpj)).toBe(true);
    },
  );

  it.each([
    '11.222.333/0001-82',
    '12.ABC.345/01DF-35',
    '00.000.000/0000-00',
    '12.ABC.345/01DE-3A',
    '11222333',
    '',
  ])('CNPJ "%s" não vale', (cnpj) => {
    expect(isCnpj(cnpj)).toBe(false);
  });
});

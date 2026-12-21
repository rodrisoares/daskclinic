import { DEFAULT_PORT, resolvePort } from './port';

describe('resolvePort', () => {
  it('usa a porta padrão quando PORT não está definida', () => {
    expect(resolvePort(undefined)).toBe(DEFAULT_PORT);
    expect(DEFAULT_PORT).toBe(3002);
  });

  it('usa a porta padrão quando PORT está vazia ou só com espaços', () => {
    expect(resolvePort('')).toBe(DEFAULT_PORT);
    expect(resolvePort('   ')).toBe(DEFAULT_PORT);
  });

  it('aceita uma porta válida, inclusive com espaços em volta', () => {
    expect(resolvePort('3012')).toBe(3012);
    expect(resolvePort(' 3012 ')).toBe(3012);
  });

  it('aceita os limites 1 e 65535', () => {
    expect(resolvePort('1')).toBe(1);
    expect(resolvePort('65535')).toBe(65535);
  });

  it.each(['0', '65536', 'abc', '30a2', '-1', '3012.5', '0x10', '1e3'])(
    'recusa o valor %p',
    (value) => {
      expect(() => resolvePort(value)).toThrow(/PORT inválida/);
    },
  );
});

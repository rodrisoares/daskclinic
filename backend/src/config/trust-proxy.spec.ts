import { trustedProxies } from './trust-proxy';

describe('trustedProxies', () => {
  it('sem proxy: vazia fora de produção, ou false', () => {
    expect(trustedProxies({})).toBe(false);
    expect(trustedProxies({ TRUST_PROXY: ' FALSE ' })).toBe(false);
    expect(
      trustedProxies({ NODE_ENV: 'production', TRUST_PROXY: 'false' }),
    ).toBe(false);
  });

  it('em produção, vazia é recusada', () => {
    expect(() => trustedProxies({ NODE_ENV: 'production' })).toThrow(
      'TRUST_PROXY não definida',
    );
  });

  it('aceita IPs e faixas, de IPv4 e IPv6', () => {
    expect(
      trustedProxies({ TRUST_PROXY: '127.0.0.1, 10.0.0.0/8,::1,fd00::/8' }),
    ).toEqual(['127.0.0.1', '10.0.0.0/8', '::1', 'fd00::/8']);
  });

  it.each([
    'true',
    '1',
    '*',
    'loopback',
    '10.0.0.0/33',
    '0.0.0.0/0',
    '::/0',
    '::1/129',
    '10.0.0.0/8/8',
    '10.0.0.0/',
    '999.0.0.1',
    '127.0.0.1,',
  ])('recusa %s', (value) => {
    expect(() => trustedProxies({ TRUST_PROXY: value })).toThrow(
      'TRUST_PROXY inválida',
    );
  });
});

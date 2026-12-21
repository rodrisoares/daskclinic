import { corsOrigins } from './cors-origins';

describe('corsOrigins', () => {
  it('fora de produção, vazia vale o front local', () => {
    expect(corsOrigins({})).toEqual(['http://localhost:5173']);
    expect(corsOrigins({ CORS_ORIGIN: ' , ' })).toEqual([
      'http://localhost:5173',
    ]);
  });

  it('em produção, vazia é recusada', () => {
    expect(() => corsOrigins({ NODE_ENV: 'production' })).toThrow(
      'CORS_ORIGIN não definida',
    );
  });

  it('aceita várias, sem espaços nem repetidas', () => {
    expect(
      corsOrigins({
        CORS_ORIGIN:
          'https://app.exemplo.com.br, http://localhost:5183,http://localhost:5183',
      }),
    ).toEqual(['https://app.exemplo.com.br', 'http://localhost:5183']);
  });

  it.each([
    '*',
    'null',
    'https://*.exemplo.com.br',
    'https://app.exemplo.com.br/',
    'https://app.exemplo.com.br/entrar',
    'app.exemplo.com.br',
    'ftp://app.exemplo.com.br',
    'HTTPS://App.exemplo.com.br',
    'https://app.exemplo.com.br:443',
  ])('recusa %s', (value) => {
    expect(() => corsOrigins({ CORS_ORIGIN: value })).toThrow(
      `CORS_ORIGIN inválida: "${value}"`,
    );
  });
});

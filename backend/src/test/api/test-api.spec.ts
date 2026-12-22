import { type Server, createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { isPortInUse, startTestApi, testApiEnv, testApiPort } from './test-api';

const TEST_DB = 'postgresql://postgres:x@localhost:5432/daskclinic_test';
const DEV_DB = 'postgresql://daskclinic_app:x@localhost:5432/daskclinic';

describe('testApiPort', () => {
  it('usa a 3012, e não a PORT de desenvolvimento', () => {
    expect(testApiPort({ PORT: '3002' })).toBe(3012);
    expect(testApiPort({ TEST_API_PORT: ' ' })).toBe(3012);
  });

  it('aceita outra porta na TEST_API_PORT', () => {
    expect(testApiPort({ TEST_API_PORT: '3022' })).toBe(3022);
  });

  it('recusa uma porta inválida, com o nome da variável', () => {
    expect(() => testApiPort({ TEST_API_PORT: '99999' })).toThrow(
      'TEST_API_PORT inválida: "99999"',
    );
  });
});

describe('testApiEnv', () => {
  it('troca o banco, a porta e o CORS do ambiente de desenvolvimento', () => {
    const env = testApiEnv(TEST_DB, {
      PORT: '3002',
      DATABASE_URL: DEV_DB,
      DIRECT_URL: DEV_DB,
      CORS_ORIGIN: 'http://localhost:5173',
      LOG_LEVEL: 'debug',
      RESEND_API_KEY: 're_de_verdade',
      TURNSTILE_SECRET_KEY: 'de-verdade',
      APP_URL: 'https://app.exemplo.com.br',
    });

    expect(env.PORT).toBe('3012');
    expect(env.CORS_ORIGIN).toBe('http://localhost:5183');
    expect(env.LOG_LEVEL).toBe('debug');
    // Um teste não manda e-mail de verdade, e os links abrem o front de teste.
    expect(env.RESEND_API_KEY).toBe('');
    expect(env.TURNSTILE_SECRET_KEY).toBe('');
    expect(env.APP_URL).toBe('http://localhost:5183');
    expect(env.DIRECT_URL).toBe(TEST_DB);
    const url = new URL(env.DATABASE_URL ?? '');
    expect(url.pathname).toBe('/daskclinic_test');
    expect(url.searchParams.get('options')).toBe('-c role=daskclinic_test_app');
  });

  it('aceita outro front na TEST_CORS_ORIGIN', () => {
    const origin = 'http://localhost:5193';

    expect(testApiEnv(TEST_DB, { TEST_CORS_ORIGIN: origin }).CORS_ORIGIN).toBe(
      origin,
    );
  });

  it('recusa um banco que não é o de teste', () => {
    expect(() => testApiEnv(DEV_DB, {})).toThrow('precisa se chamar');
  });
});

describe('porta ocupada', () => {
  let server: Server;
  let port: number;

  beforeEach(async () => {
    server = createServer();
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    port = (server.address() as AddressInfo).port;
  });

  afterEach(async () => {
    if (server.listening) await new Promise((done) => server.close(done));
  });

  it('percebe quem atende na porta e quando ela fica livre', async () => {
    await expect(isPortInUse(port)).resolves.toBe(true);
    await new Promise((done) => server.close(done));
    await expect(isPortInUse(port)).resolves.toBe(false);
  });

  it('a API de teste não sobe por cima de outra', async () => {
    await expect(startTestApi({ PORT: String(port) })).rejects.toThrow(
      `A porta ${port} já está ocupada`,
    );
  });
});

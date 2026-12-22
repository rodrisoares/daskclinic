import { validateEnv } from './env.validation';

/** Um ambiente que passa na conferência. */
const valid = (extra: Record<string, string | undefined> = {}) => ({
  DATABASE_URL: 'postgresql://daskclinic_app:x@localhost:5432/daskclinic',
  JWT_SECRET: 'x'.repeat(32),
  TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  ...extra,
});

/** Os problemas da mensagem, um por linha. */
function problemsOf(env: Record<string, string | undefined>): string[] {
  try {
    validateEnv(env);
  } catch (err: unknown) {
    const lines = (err as Error).message.split('\n');
    expect(lines[0]).toBe(
      'Configuração inválida no ambiente da API (backend/.env):',
    );
    return lines.slice(1).map((line) => line.replace(/^ - /, ''));
  }
  return [];
}

describe('validateEnv', () => {
  it('devolve a porta e o ambiente, com os padrões', () => {
    expect(validateEnv(valid())).toEqual({
      port: 3002,
      nodeEnv: 'development',
    });
  });

  it('lê a porta e o ambiente do .env', () => {
    expect(
      validateEnv(
        valid({
          PORT: '3012',
          NODE_ENV: 'production',
          CORS_ORIGIN: 'https://app.exemplo.com.br',
          TRUST_PROXY: '10.0.0.0/8',
          APP_URL: 'https://app.exemplo.com.br',
          RESEND_API_KEY: 're_x',
          EMAIL_FROM: 'DaskClinic <avisos@exemplo.com.br>',
          TURNSTILE_SECRET_KEY: '0x',
        }),
      ),
    ).toEqual({ port: 3012, nodeEnv: 'production' });
  });

  it('em produção, exige os endereços, o e-mail e o captcha', () => {
    expect(problemsOf(valid({ NODE_ENV: 'production' }))).toEqual([
      'CORS_ORIGIN não definida. Em produção, diga o endereço do front, como https://app.exemplo.com.br.',
      'TRUST_PROXY não definida. Em produção, ponha os IPs do proxy, ou false se não houver um.',
      'APP_URL não definida. Em produção, ela é obrigatória.',
      'RESEND_API_KEY não definida. Em produção, ela é obrigatória.',
      'EMAIL_FROM não definida. Em produção, ela é obrigatória.',
      'TURNSTILE_SECRET_KEY não definida. Em produção, ela é obrigatória.',
    ]);
  });

  it('aceita as variáveis opcionais válidas', () => {
    expect(
      problemsOf(
        valid({
          NODE_ENV: 'test',
          LOG_LEVEL: 'debug',
          DATABASE_POOL_MAX: '20',
          DATABASE_STATEMENT_TIMEOUT_MS: '15000',
          HEALTH_HEAP_LIMIT_MB: '512',
          CORS_ORIGIN: 'http://localhost:5183',
          TRUST_PROXY: 'false',
          RATE_LIMIT_PER_MINUTE: '600',
          APP_VERSION: 'v0.3.1',
          TZ: 'UTC',
        }),
      ),
    ).toEqual([]);
  });

  it('trata as variáveis vazias como ausentes', () => {
    expect(
      problemsOf(
        valid({
          PORT: '',
          NODE_ENV: ' ',
          LOG_LEVEL: '',
          DATABASE_POOL_MAX: '',
          TZ: '',
        }),
      ),
    ).toEqual([]);
  });

  it('junta todos os problemas numa mensagem só', () => {
    expect(
      problemsOf({
        PORT: '99999',
        NODE_ENV: 'staging',
        LOG_LEVEL: 'verbose',
        DATABASE_POOL_MAX: '0',
        DATABASE_STATEMENT_TIMEOUT_MS: '2.5',
        HEALTH_HEAP_LIMIT_MB: 'muito',
        CORS_ORIGIN: '*',
        TRUST_PROXY: 'true',
        RATE_LIMIT_PER_MINUTE: '0',
        APP_VERSION: 'v'.repeat(41),
        TZ: 'America/Sao_Paulo',
        JWT_SECRET: 'curta',
        JWT_SECRET_PREVIOUS: 'curta',
        TWO_FACTOR_ENCRYPTION_KEY: 'YQ==',
        BCRYPT_ROUNDS: '3',
        APP_URL: 'http://localhost:5173/',
      }),
    ).toEqual([
      'PORT inválida: "99999". Use um número inteiro entre 1 e 65535.',
      'DATABASE_URL não definida. Copie o backend/.env.example para backend/.env e preencha as senhas.',
      'CORS_ORIGIN inválida: "*". Use só o endereço do front, sem caminho nem barra no fim, como http://localhost:5173. Separe vários por vírgula.',
      'TRUST_PROXY inválida: "true". Use false, ou os IPs e faixas (CIDR) do proxy separados por vírgula, como 10.0.0.0/8.',
      'NODE_ENV inválida: "staging". Use development, test, production ou deixe vazia.',
      'LOG_LEVEL inválida: "verbose". Use fatal, error, warn, info, debug, trace, silent ou deixe vazia.',
      'DATABASE_POOL_MAX inválida: "0". Use um número inteiro maior que zero ou deixe vazia.',
      'DATABASE_STATEMENT_TIMEOUT_MS inválida: "2.5". Use um número inteiro maior que zero ou deixe vazia.',
      'HEALTH_HEAP_LIMIT_MB inválida: "muito". Use um número inteiro maior que zero ou deixe vazia.',
      'RATE_LIMIT_PER_MINUTE inválida: "0". Use um número inteiro maior que zero ou deixe vazia.',
      'APP_VERSION passa de 40 caracteres. Use a tag ou o hash curto da versão.',
      'JWT_SECRET curta demais: use 32 caracteres ou mais.',
      'JWT_SECRET_PREVIOUS curta demais: use 32 caracteres ou mais, ou deixe vazia.',
      'TWO_FACTOR_ENCRYPTION_KEY inválida: precisa ter 32 bytes em base64.',
      'BCRYPT_ROUNDS inválida: "3". Use um número de 4 a 15 ou deixe vazia.',
      'APP_URL inválida: "http://localhost:5173/". Use só o endereço do front, sem caminho nem barra no fim.',
      'TZ precisa ser UTC (ou ficar vazia), e não "America/Sao_Paulo". A API grava as datas em UTC e mostra cada clínica no fuso dela.',
    ]);
  });

  it('não repete a URL do banco, que traz a senha', () => {
    let message = '';
    try {
      validateEnv({ DATABASE_URL: 'mysql://app:SenhaSecreta@localhost/x' });
    } catch (err: unknown) {
      message = (err as Error).message;
    }

    expect(message).toContain('DATABASE_URL precisa começar com postgresql://');
    expect(message).not.toContain('SenhaSecreta');
  });
});

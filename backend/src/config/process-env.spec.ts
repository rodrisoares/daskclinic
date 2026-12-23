import { logLevel } from '../common/logging/logger-options';
import { generalRule } from '../modules/rate-limit/general-rate-limit';
import { poolOptions, statementTimeoutMs } from '../prisma/prisma.service';
import { authConfigProblems, emailConfig } from './auth-config';
import { validateEnv } from './env.validation';
import { applyAppTimeZone, timeZoneProblem } from './timezone';

/** Na API, ninguém passa o ambiente: cada leitura usa o do processo. */
describe('sem argumento, vale o ambiente do processo', () => {
  const original = process.env;
  beforeEach(() => {
    process.env = {
      DATABASE_URL: 'postgresql://daskclinic_app:x@localhost:5432/daskclinic',
      JWT_SECRET: 'x'.repeat(32),
      TWO_FACTOR_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
      PORT: '3055',
      TZ: 'UTC',
      LOG_LEVEL: 'warn',
      RATE_LIMIT_PER_MINUTE: '77',
      DATABASE_POOL_MAX: '9',
      DATABASE_STATEMENT_TIMEOUT_MS: '1234',
    };
  });
  afterEach(() => {
    process.env = original;
  });

  it('a configuração da API', () => {
    expect(validateEnv().port).toBe(3055);
    expect(authConfigProblems()).toEqual([]);
    expect(emailConfig().resendApiKey).toBeUndefined();
    expect(timeZoneProblem()).toBeNull();
    applyAppTimeZone();
    expect(process.env.TZ).toBe('UTC');
  });

  it('os limites e o nível do log', () => {
    expect(logLevel()).toBe('warn');
    expect(generalRule().limit).toBe(77);
    expect(poolOptions().max).toBe(9);
    expect(statementTimeoutMs()).toBe(1234);
  });
});

import { authConfig, authConfigProblems, emailConfig } from './auth-config';
import { missingSecrets } from './secrets';

const secrets = missingSecrets({});

describe('authConfig', () => {
  it('os padrões de desenvolvimento', () => {
    expect(authConfig(secrets)).toEqual({
      jwtSecret: secrets.JWT_SECRET,
      previousJwtSecret: undefined,
      twoFactorKey: Buffer.from(secrets.TWO_FACTOR_ENCRYPTION_KEY, 'base64'),
      bcryptRounds: 12,
      appUrl: 'http://localhost:5173',
      secureCookies: false,
      turnstileSecret: undefined,
    });
    expect(emailConfig({})).toEqual({
      resendApiKey: undefined,
      from: 'DaskClinic <onboarding@resend.dev>',
      webhookSecret: undefined,
    });
  });

  it('os links seguem o front do CORS, a não ser que haja um APP_URL', () => {
    const env = { ...secrets, CORS_ORIGIN: 'http://localhost:5183' };
    expect(authConfig(env).appUrl).toBe('http://localhost:5183');
    const APP_URL = 'https://app.exemplo.com.br';
    expect(authConfig({ ...env, APP_URL })).toMatchObject({
      appUrl: APP_URL,
      secureCookies: true,
    });
  });

  it('sem as chaves, diz o que falta', () => {
    expect(() => authConfig({})).toThrow('JWT_SECRET não definida');
  });

  it.each(['3', '16', '10,5', 'doze', '-12'])(
    'o custo da senha fora da faixa não passa: %s',
    (BCRYPT_ROUNDS) => {
      expect(authConfigProblems({ ...secrets, BCRYPT_ROUNDS })).toEqual([
        expect.stringContaining(`BCRYPT_ROUNDS inválida: "${BCRYPT_ROUNDS}"`),
      ]);
    },
  );

  it.each([4, 15])('o custo da senha vale nas pontas da faixa: %i', (cost) => {
    const env = { ...secrets, BCRYPT_ROUNDS: String(cost) };
    expect(authConfigProblems(env)).toEqual([]);
    expect(authConfig(env).bcryptRounds).toBe(cost);
  });
});

describe('missingSecrets', () => {
  it('sorteia só o que falta', () => {
    expect(Object.keys(secrets)).toEqual([
      'JWT_SECRET',
      'TWO_FACTOR_ENCRYPTION_KEY',
    ]);
    expect(missingSecrets(secrets)).toEqual({});
    expect(missingSecrets({}).JWT_SECRET).not.toBe(secrets.JWT_SECRET);
    expect(
      Object.keys(missingSecrets({ ...secrets, JWT_SECRET: 'curta' })),
    ).toEqual(['JWT_SECRET']);
  });
});

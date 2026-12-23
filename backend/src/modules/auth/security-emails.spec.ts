import { emailChangeCodeEmail } from './security-emails';

describe('emailChangeCodeEmail', () => {
  const before = { ...process.env };
  beforeAll(() => {
    process.env.JWT_SECRET = 'a'.repeat(64);
    process.env.TWO_FACTOR_ENCRYPTION_KEY = Buffer.alloc(32).toString('base64');
  });
  afterAll(() => {
    process.env = before;
  });

  it('leva o código só no corpo, e o link só quando a clínica pediu', () => {
    const own = emailChangeCodeEmail('ana@exemplo.com', '123456');
    expect(own.content.subject).not.toContain('123456');
    expect(JSON.stringify(own.content)).toContain('123456');
    expect(own.content.button).toBeUndefined();
    const byClinic = emailChangeCodeEmail('ana@exemplo.com', '123456', true);
    expect(byClinic.content.button).toBeDefined();
  });
});

import { formatSecretForDisplay } from './totp';

describe('formatSecretForDisplay', () => {
  it('separa a chave em grupos de 4', () => {
    expect(formatSecretForDisplay('JBSWY3DPEH')).toBe('JBSW Y3DP EH');
    expect(formatSecretForDisplay('')).toBe('');
  });
});

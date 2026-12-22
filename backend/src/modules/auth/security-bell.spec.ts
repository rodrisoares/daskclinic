import type { ClientInfo } from './auth-types';
import { securityBellText } from './security-bell';

const text = (userAgent: string) =>
  securityBellText(
    'new-device',
    { userAgent, ip: '203.0.113.7' } as ClientInfo,
    '22/12 às 14:05',
  );
const CHROME = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0';

describe('acesso novo no sino', () => {
  it.each([
    [
      `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Safari/537.36`,
      'Novo acesso pelo Chrome no Windows, em 22/12 às 14:05.',
    ],
    [
      `Mozilla/5.0 (Desconhecido) ${CHROME} Safari/537.36`,
      'Novo acesso pelo Chrome, em 22/12 às 14:05.',
    ],
    ['', 'Novo acesso por um aparelho desconhecido, em 22/12 às 14:05.'],
  ])('%s', (userAgent, expected) => {
    expect(text(userAgent)).toBe(expected);
  });
});

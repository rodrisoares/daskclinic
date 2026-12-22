/** "Chrome no Windows 10 ou 11", pelo que o navegador contou. */
export const deviceText = ({
  browser,
  os,
}: {
  browser: string | null;
  os: string | null;
}): string =>
  [browser, os?.replace('/', ' ou ')].filter(Boolean).join(' no ') ||
  'Aparelho desconhecido';

/**
 * `npm run secrets`: sorteia as chaves do login que faltam no `backend/.env` e
 * mostra as linhas para colar nele. Não muda o arquivo, e não mostra nem troca
 * as chaves que já existem.
 */
import { loadEnvFile } from '../config/env-file';
import { missingSecrets } from '../config/secrets';

loadEnvFile();
const lines = Object.entries(missingSecrets(process.env)).map(
  ([name, value]) => `${name}="${value}"`,
);
console.log(
  lines.length > 0
    ? `[secrets] cole no backend/.env:\n\n${lines.join('\n')}\n`
    : '[secrets] o backend/.env já tem as chaves do login.',
);

// Testes de integração (`npm run test:int`): arquivos `*.int-spec.ts` dentro
// de `src/`, no banco `daskclinic_test`, nunca no banco do `.env`. O
// `npm run test:int` prepara o banco antes (cria, aplica as migrations e o
// papel dos testes) e roda em série (`--runInBand`), porque os arquivos
// dividem o mesmo banco. O `npm test` (unitários) não depende de banco.
import base from './jest.config.mjs';

/** @type {import('jest').Config} */
const config = {
  ...base,
  testRegex: '.*\\.int-spec\\.ts$',
  // O piso de cobertura vale para os unitários.
  coverageThreshold: undefined,
  setupFiles: ['<rootDir>/test/integration/setup-env.ts'],
  testTimeout: 60_000,
};

export default config;

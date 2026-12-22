// Testes unitários (`npm test`): arquivos `*.spec.ts` dentro de `src/`.

/**
 * Pacotes de `node_modules` publicados só como ESM. No Node 22, o Jest não
 * carrega ESM a partir de código CommonJS (só a partir do Node 24.9), então
 * estes pacotes passam pelo ts-jest e viram CommonJS antes do teste.
 * Hoje: o `path-to-regexp` 9, que o `@fastify/middie` usa por dentro do
 * adaptador Fastify do NestJS, e o `cookie`, que o `@fastify/cookie` carrega
 * com um `import()` (por isso os dois entram). Ao subir para o Node 24.9 ou
 * mais novo, a lista pode sair.
 */
const ESM_ONLY_PACKAGES = ['path-to-regexp', '@fastify/cookie', 'cookie'];

const SEP = '[\\\\/]';
const esmOnly = ESM_ONLY_PACKAGES.join('|').replaceAll('/', SEP);

/** @type {import('jest').Config} */
const config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': 'ts-jest',
    // Só os pacotes ESM da lista chegam aqui (ver transformIgnorePatterns).
    '^.+\\.js$': [
      'ts-jest',
      {
        tsconfig: {
          allowJs: true,
          module: 'commonjs',
          target: 'ES2023',
          isolatedModules: true,
        },
      },
    ],
  },
  // Ignora `node_modules`, menos os pacotes ESM da lista, mesmo quando estão
  // dentro do `node_modules` de outro pacote.
  transformIgnorePatterns: [
    `^(?!.*${SEP}node_modules${SEP}(${esmOnly})${SEP}).*${SEP}node_modules${SEP}`,
  ],
  // Só o código da API: os testes e os ajudantes deles ficam de fora.
  collectCoverageFrom: [
    '**/*.ts',
    '!main.ts',
    '!**/*.spec.ts',
    '!**/*.int-spec.ts',
    '!test/**',
  ],
  coverageDirectory: '../coverage',
  // Piso do `npm run test:cov`, um pouco abaixo da cobertura de 21/12/2026
  // (95, 92, 91 e 95). Sobe junto com ela; não baixa para um código passar.
  coverageThreshold: {
    global: { statements: 93, branches: 90, functions: 89, lines: 93 },
  },
  testEnvironment: 'node',
  globalSetup: '<rootDir>/../jest.global-setup.mjs',
};

export default config;

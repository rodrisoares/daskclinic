# DaskClinic API · documentação técnica do backend

> Atualizada em 21/12/2026. Cobre a pasta `backend/`. Esta doc cresce junto com o código: cada mudança no backend atualiza a seção da área que mudou. O banco (papéis, extensões, funções, migrations e banco de teste) está na [`banco-de-dados-documentacao-tecnica.md`](../database/banco-de-dados-documentacao-tecnica.md).

## 1. Visão geral

A API da DaskClinic serve o front (`frontend/`) e, mais tarde, o link público das clínicas. Hoje ela tem a estrutura e o banco ligado:
- sobe e responde sob o prefixo `/api`;
- conecta no PostgreSQL pelo Prisma e confere a conexão e o papel na subida;
- tem a checagem e os testes prontos, unitários e de integração.

Ainda não há tabelas, rotas de negócio nem autenticação.

## 2. Tecnologias

| Peça | Versão | Observação |
|---|---|---|
| Node.js | 22.22.2 ou mais novo | campo `engines` do `package.json` |
| NestJS | 11 (`@nestjs/*` ^11.2.14) | mesma linha do DaskFinances, de onde vêm autenticação, segurança e RLS |
| Fastify | 5 | adaptador `@nestjs/platform-fastify` |
| Prisma | 7.10 (`prisma` e `@prisma/client` ^7.10.1) | gerador `prisma-client-js`. Fixado no 7: o `latest` do npm aponta para o 8.0 RC |
| `@prisma/adapter-pg` + `pg` | 7.10 + 8.23 | conexão do Prisma com o PostgreSQL, com o pool do `pg` |
| TypeScript | 6.0 | o 7 ainda não funciona com o typescript-eslint nem com o ts-jest |
| Jest + ts-jest | 30 + 29 | testes unitários e de integração |
| tsx | 4 | roda os scripts em TypeScript (`db:role` e o preparo do banco de teste) |
| ESLint + typescript-eslint | 10 + 8 | regras com checagem de tipos |
| Prettier | 3 | aspas simples e vírgula no fim |

O `overrides` do `package.json` força o `effect` `^3.22.6`, por causa de uma falha alta no 3.20.0 que o CLI do Prisma traz. Os detalhes estão na doc do banco.

## 3. Estrutura de pastas

```
backend/
├── src/
│   ├── main.ts                 # carrega o .env, confere a DATABASE_URL e sobe a API
│   ├── app.factory.ts          # createApp() e configureApp(): Fastify + prefixo /api
│   ├── app.module.ts           # módulo raiz; cada área entra como um módulo próprio
│   ├── cli/
│   │   └── db-role.ts          # npm run db:role: cria ou atualiza o papel daskclinic_app
│   ├── config/
│   │   ├── env-file.ts         # loadEnvFile(): lê o .env sem passar por cima do ambiente
│   │   └── port.ts             # resolvePort(): lê e valida PORT
│   ├── database/
│   │   ├── app-role.ts         # o papel da API: nome, conferência e comandos de criação
│   │   ├── connection-error.ts # mensagens em português para as falhas de conexão
│   │   └── database-url.ts     # leitura e comparação das URLs do Postgres
│   ├── prisma/
│   │   ├── schema.prisma       # esquema do banco (ainda sem tabelas)
│   │   ├── migrations/         # migrations em SQL
│   │   ├── prisma.module.ts    # PrismaModule global
│   │   └── prisma.service.ts   # PrismaService: pool, conferência na subida e desligamento
│   └── test/integration/       # preparo e ajudantes dos testes de integração
├── .env.example                # modelo do .env (o .env fica fora do git)
├── prisma.config.ts            # configuração do CLI do Prisma (usa a DIRECT_URL)
├── jest.config.mjs             # Jest dos testes unitários (ver seção 6)
├── jest.int.config.mjs         # Jest dos testes de integração
├── eslint.config.mjs
├── nest-cli.json
├── tsconfig.json               # TypeScript estrito, usado pelo typecheck e pelo ESLint
└── tsconfig.build.json         # o mesmo, sem os testes, usado pelo build
```

## 4. Subida

1. **`.env`:** o `main.ts` carrega o `backend/.env` com o `loadEnvFile()`. O que já está no ambiente vale mais: `PORT=3012` no terminal ganha do `PORT` do arquivo.
2. **Porta:** lida com `resolvePort(process.env.PORT)`.
   - Sem `PORT`, a porta é a **3002**.
   - Um valor que não seja um inteiro entre 1 e 65535 derruba a subida com a mensagem "PORT inválida".
3. **`DATABASE_URL`:** conferida antes de criar a aplicação.
   - Sem ela, a subida para com "DATABASE_URL não definida".
   - Se ela não for uma URL `postgresql://` com o nome do banco, a subida para com "DATABASE_URL não é uma URL válida".
   - A mensagem nunca repete a URL.
4. **Aplicação:** o `createApp()` cria a API sobre o Fastify e chama o `configureApp()`, que põe todas as rotas sob `/api`.
   - O `createApp()` não abre a porta: os testes usam a mesma função e mandam as requisições por `inject`.
   - O `main.ts` passa `abortOnError: false`, para um erro na subida chegar à mensagem final em vez de encerrar o processo com `abort`.
5. **Banco:** o `PrismaModule` é global, e o `PrismaService` confere a conexão no `onModuleInit`.
   - Ele lê `rolsuper` e `rolbypassrls` do papel conectado. Se o papel for superusuário ou tiver BYPASSRLS, a API não sobe, em nenhum ambiente: "A API não sobe sem o RLS: ...".
   - Sem conexão, a API não sobe e diz o motivo em português, pelo `describeConnectionError()`: Postgres fora do ar (com o host e a porta), servidor não encontrado, senha recusada, banco que não existe, papel sem permissão, excesso de conexões.
   - O texto do Postgres local não é usado, porque chega com os acentos quebrados. Um caso desconhecido mostra o texto original, sem o cabeçalho do Prisma.
6. **Escuta:** o `listen` sem `host` faz o Fastify escutar só em `localhost` (`::1` e `127.0.0.1`). A primeira versão roda apenas na máquina de quem desenvolve ou testa.
7. **Erro na subida:** o processo registra só a mensagem do erro, nunca o objeto (que pode trazer a URL com a senha), e sai com o código 1.
   - Com a porta ocupada, o Nest também registra o `EADDRINUSE`, então o erro aparece duas vezes.
8. **Desligamento:** o `enableShutdownHooks()` faz o `PrismaService` fechar o pool quando a API para.

Outros comportamentos:
- Uma rota que não existe responde 404 em JSON, no formato padrão do NestJS. O envelope de erros com código próprio ainda não existe.
- O corpo das requisições segue o limite padrão do Fastify (1 MB, resposta 413).

## 5. Comandos

Todos rodam dentro de `backend/`.

| Comando | O que faz |
|---|---|
| `npm run start:dev` | sobe a API em modo de observação, na porta 3002 |
| `npm run build` | gera o cliente do Prisma e compila para `dist/` |
| `npm run start:prod` | roda o que está em `dist/` |
| `npm run typecheck` | checa os tipos (`tsc --noEmit`) |
| `npm run lint` | ESLint em `src/` (`lint:fix` corrige o que der) |
| `npm run format` | Prettier em `src/` |
| `npm test` | testes unitários (`test:watch` e `test:cov` também existem) |
| `npm run test:int` | prepara o banco `daskclinic_test` e roda os testes de integração, em série |
| `npm run test:int:db` | só prepara o banco `daskclinic_test` |
| `npm run db:role` | cria ou atualiza o papel `daskclinic_app` com a senha da `DATABASE_URL` |
| `npx prisma migrate deploy` | aplica as migrations no banco da `DIRECT_URL` |
| `npx prisma migrate status` | diz se o banco está em dia com as migrations |
| `npm run audit` | `npm audit` só das dependências de produção, a partir de "high" |

O `npm ci` roda o `prisma generate` no fim (`postinstall`). Para subir numa porta de teste: `PORT=3012`, por exemplo.

## 6. Testes

### Unitários (`npm test`)

- **Onde ficam:** arquivos `*.spec.ts` ao lado do código, dentro de `src/`. Não dependem de banco.
- **Hoje:** 97 testes em 8 arquivos.
  - `config/port.spec.ts`: a porta padrão, os valores válidos e os recusados.
  - `config/env-file.spec.ts`: a leitura do `.env`, o ambiente que vale mais, o arquivo ausente.
  - `app.factory.spec.ts`: o prefixo `/api`, o 404 em JSON e a conferência do banco na subida (com o `checkAppRole` trocado por um falso).
  - `prisma/prisma.service.spec.ts`: o pool, a `DATABASE_URL` ausente ou inválida e as recusas da subida, com o `$queryRaw` falso.
  - `database/app-role.spec.ts`, `database/database-url.spec.ts` e `database/connection-error.spec.ts`: o papel e os comandos dele, as URLs e as mensagens de conexão. Conferem também que nenhuma mensagem repete a senha.
  - `test/integration/test-database.spec.ts`: as travas do banco de teste.
- **Pacotes só em ESM:** no Node 22, o Jest não carrega ESM a partir de código CommonJS (só a partir do Node 24.9). Por isso o `jest.config.mjs` tem a lista `ESM_ONLY_PACKAGES`: os pacotes dela passam pelo ts-jest e viram CommonJS antes do teste.
  - Hoje a lista tem só o `path-to-regexp` 9, que o `@fastify/middie` usa por dentro do adaptador Fastify.
  - Um teste que falhe com "Must use import to load ES Module" pede o pacote nessa lista.
  - Ao subir para o Node 24.9 ou mais novo, a lista pode sair.
- **`process.env` no Jest:** cada arquivo de teste tem uma cópia isolada. O `process.loadEnvFile` do Node grava no ambiente do processo, fora dessa cópia, por isso o projeto usa o `loadEnvFile()` próprio.

### Integração (`npm run test:int`)

- **Onde ficam:** arquivos `*.int-spec.ts` ao lado do código. Rodam no banco `daskclinic_test`, nunca no `daskclinic` (as travas estão na doc do banco).
- **Hoje:** 37 testes em 3 arquivos.
  - `prisma/init-migration.int-spec.ts`: as extensões, as funções dos GUCs lidas pelo papel dos testes, a busca sem acento num índice de trigramas, o gatilho das tabelas só de inclusão e os limites do papel.
  - `database/app-role.int-spec.ts`: os comandos do `db:role` rodados de verdade para um papel provisório, numa transação que volta atrás. Inclui a senha em SCRAM e o banco de teste fechado para PUBLIC.
  - `prisma/prisma.service.int-spec.ts`: a subida com o papel dos testes e as recusas (superusuário, BYPASSRLS, senha errada, banco fora do ar, banco que não existe).
- A configuração está no `jest.int.config.mjs`: a mesma dos unitários, com o `setup-env.ts` e até 60 s por teste.

## 7. Convenções

- TypeScript estrito (`strict: true`). A exceção é `strictPropertyInitialization: false`, como no padrão do NestJS, porque os DTOs são preenchidos pelo `class-transformer`.
- Nomes em inglês; comentários e mensagens em português.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Nos testes (`*.spec.ts` e `*.int-spec.ts`), as regras de "unsafe" e `any` do typescript-eslint ficam desligadas, porque os mocks esbarram nelas sem risco real.
- **Segredos:** nenhuma mensagem, log ou erro repete uma URL do banco ou uma senha. Os scripts mostram só o host, a porta e o nome do banco.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).

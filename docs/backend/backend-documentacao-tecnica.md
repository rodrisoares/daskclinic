# DaskClinic API · documentação técnica do backend

> Atualizada em 21/12/2026. Cobre a pasta `backend/`. Esta doc cresce junto com o código: cada mudança no backend atualiza a seção da área que mudou.

## 1. Visão geral

A API da DaskClinic serve o front (`frontend/`) e, mais tarde, o link público das clínicas. Hoje ela tem só a estrutura: sobe, responde sob o prefixo `/api` e tem a checagem e os testes prontos. Ainda não há banco, rotas de negócio nem autenticação.

## 2. Tecnologias

| Peça | Versão | Observação |
|---|---|---|
| Node.js | 22.22.2 ou mais novo | campo `engines` do `package.json` |
| NestJS | 11 (`@nestjs/*` ^11.2.14) | mesma linha do DaskFinances, de onde vêm autenticação, segurança e RLS |
| Fastify | 5 | adaptador `@nestjs/platform-fastify` |
| TypeScript | 6.0 | o 7 ainda não funciona com o typescript-eslint nem com o ts-jest |
| Jest + ts-jest | 30 + 29 | testes unitários |
| ESLint + typescript-eslint | 10 + 8 | regras com checagem de tipos |
| Prettier | 3 | aspas simples e vírgula no fim |

## 3. Estrutura de pastas

```
backend/
├── src/
│   ├── main.ts              # sobe a API na porta de PORT (padrão 3002)
│   ├── app.factory.ts       # createApp() e configureApp(): Fastify + prefixo /api
│   ├── app.module.ts        # módulo raiz; cada área entra como um módulo próprio
│   └── config/
│       └── port.ts          # resolvePort(): lê e valida PORT
├── jest.config.mjs          # configuração do Jest (ver seção 6)
├── eslint.config.mjs
├── nest-cli.json
├── tsconfig.json            # TypeScript estrito, usado pelo typecheck e pelo ESLint
└── tsconfig.build.json      # o mesmo, sem os testes, usado pelo build
```

## 4. Subida

- `createApp()` cria a aplicação NestJS sobre o Fastify e chama `configureApp()`, que põe todas as rotas sob `/api`. Ela não abre a porta: os testes usam a mesma função e mandam as requisições por `inject`.
- `main.ts` lê a porta com `resolvePort(process.env.PORT)` e chama `listen`.
  - Sem `PORT`, a porta é a **3002**.
  - Um valor que não seja um inteiro entre 1 e 65535 derruba a subida com a mensagem "PORT inválida".
  - Sem `host`, o Fastify escuta só em `localhost`. A primeira versão roda apenas na máquina de quem desenvolve ou testa.
- Uma rota que não existe responde 404 em JSON, no formato padrão do NestJS. O envelope de erros com código próprio ainda não existe.
- O corpo das requisições segue o limite padrão do Fastify (1 MB, resposta 413).

## 5. Comandos

Todos rodam dentro de `backend/`.

| Comando | O que faz |
|---|---|
| `npm run start:dev` | sobe a API em modo de observação, na porta 3002 |
| `npm run build` | compila para `dist/` |
| `npm run start:prod` | roda o que está em `dist/` |
| `npm run typecheck` | checa os tipos (`tsc --noEmit`) |
| `npm run lint` | ESLint em `src/` (`lint:fix` corrige o que der) |
| `npm run format` | Prettier em `src/` |
| `npm test` | testes unitários (`test:watch` e `test:cov` também existem) |
| `npm run audit` | `npm audit` só das dependências de produção, a partir de "high" |

Para subir numa porta de teste: `PORT=3012`, por exemplo.

## 6. Testes

- **Onde ficam:** arquivos `*.spec.ts` ao lado do código, dentro de `src/`.
- **Hoje:** 15 testes em 2 arquivos.
  - `config/port.spec.ts`: a porta padrão, os valores válidos e os recusados.
  - `app.factory.spec.ts`: o prefixo `/api` e o 404 em JSON.
- **Pacotes só em ESM:** no Node 22, o Jest não carrega ESM a partir de código CommonJS (só a partir do Node 24.9). Por isso o `jest.config.mjs` tem a lista `ESM_ONLY_PACKAGES`: os pacotes dela passam pelo ts-jest e viram CommonJS antes do teste.
  - Hoje a lista tem só o `path-to-regexp` 9, que o `@fastify/middie` usa por dentro do adaptador Fastify.
  - Um teste que falhe com "Must use import to load ES Module" pede o pacote nessa lista.
  - Ao subir para o Node 24.9 ou mais novo, a lista pode sair.

## 7. Convenções

- TypeScript estrito (`strict: true`). A exceção é `strictPropertyInitialization: false`, como no padrão do NestJS, porque os DTOs são preenchidos pelo `class-transformer`.
- Nomes em inglês; comentários e mensagens em português.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Nos testes, as regras de "unsafe" e `any` do typescript-eslint ficam desligadas, porque os mocks esbarram nelas sem risco real.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).

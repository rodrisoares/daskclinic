# DaskClinic API · documentação técnica do backend

> Atualizada em 21/12/2026. Cobre a pasta `backend/`. Esta doc cresce junto com o código: cada mudança no backend atualiza a seção da área que mudou. O banco (papéis, extensões, funções, migrations e banco de teste) está na [`banco-de-dados-documentacao-tecnica.md`](../database/banco-de-dados-documentacao-tecnica.md).

## 1. Visão geral

A API da DaskClinic serve o front (`frontend/`) e, mais tarde, o link público das clínicas. Hoje ela tem a estrutura e o banco ligado:
- sobe e responde sob o prefixo `/api`;
- conecta no PostgreSQL pelo Prisma e confere a conexão e o papel na subida;
- diz ao banco, em cada consulta, quem pede e de qual clínica, pelo contexto da requisição e o proxy do RLS (seção 5);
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
│   ├── common/context/
│   │   ├── request-context.ts        # o contexto do RLS: runAs...(), setRequestIdentity()
│   │   └── request-context.plugin.ts # gancho do Fastify que abre o contexto em toda requisição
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
│   │   ├── prisma.service.ts   # PrismaService: pool, conferência na subida, desligamento e o proxy
│   │   ├── rls-client.ts       # createRlsClient(): o proxy que grava os GUCs do RLS
│   │   ├── rls-catalog.ts      # RLS_CATALOG: cada modelo e o tipo da sua tabela
│   │   ├── rls-policies.ts     # expectedPolicies(): o texto da política de cada tipo
│   │   └── rls-check.ts        # findRlsProblems(): a conferência do RLS no banco
│   └── test/integration/       # preparo e ajudantes dos testes de integração
├── .env.example                # modelo do .env (o .env fica fora do git)
├── prisma.config.ts            # configuração do CLI do Prisma (usa a DIRECT_URL)
├── jest.config.mjs             # Jest dos testes unitários (ver seção 7)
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
4. **Aplicação:** o `createApp()` cria a API sobre o Fastify e chama o `configureApp()`, que põe todas as rotas sob `/api` e liga o gancho que abre o contexto do RLS em toda requisição.
   - O `createApp()` não abre a porta: os testes usam a mesma função e mandam as requisições por `inject`.
   - O `main.ts` passa `abortOnError: false`, para um erro na subida chegar à mensagem final em vez de encerrar o processo com `abort`.
5. **Banco:** o `PrismaModule` é global, e o `PrismaService` confere a conexão no `onModuleInit`.
   - Ele lê `rolsuper` e `rolbypassrls` do papel conectado. Se o papel for superusuário ou tiver BYPASSRLS, a API não sobe, em nenhum ambiente: "A API não sobe sem o RLS: ...".
   - Sem conexão, a API não sobe e diz o motivo em português, pelo `describeConnectionError()`: Postgres fora do ar (com o host e a porta), servidor não encontrado, senha recusada, banco que não existe, papel sem permissão, excesso de conexões.
   - O texto do Postgres local não é usado, porque chega com os acentos quebrados. Um caso desconhecido mostra o texto original, sem o cabeçalho do Prisma.
   - A conferência roda no cliente original, sem o proxy do RLS, porque a subida acontece fora de qualquer contexto.
6. **Escuta:** o `listen` sem `host` faz o Fastify escutar só em `localhost` (`::1` e `127.0.0.1`). A primeira versão roda apenas na máquina de quem desenvolve ou testa.
7. **Erro na subida:** o processo registra só a mensagem do erro, nunca o objeto (que pode trazer a URL com a senha), e sai com o código 1.
   - Com a porta ocupada, o Nest também registra o `EADDRINUSE`, então o erro aparece duas vezes.
8. **Desligamento:** o `enableShutdownHooks()` faz o `PrismaService` fechar o pool quando a API para.

Outros comportamentos:
- Uma rota que não existe responde 404 em JSON, no formato padrão do NestJS. O envelope de erros com código próprio ainda não existe.
- O corpo das requisições segue o limite padrão do Fastify (1 MB, resposta 413).

## 5. Contexto da requisição e RLS

O isolamento entre as clínicas fica no banco, pelo RLS. A API diz ao banco quem pede gravando 4 GUCs no começo de cada transação: `app.user_id`, `app.clinic_id`, `app.platform_role` e `app.support_access`. As políticas leem esses valores pelas funções da doc do banco. Três peças fazem esse trabalho, e uma quarta confere o banco nos testes.

### Contexto (`common/context/request-context.ts`)

Um `AsyncLocalStorage` guarda quem pede (`userId`), a clínica ativa (`clinicId`), o papel na plataforma (`platformRole`) e o acesso de suporte em andamento (`supportAccessId`).

- **Em toda requisição,** o gancho `onRequest` do Fastify (`request-context.plugin.ts`, ligado no `configureApp()`) abre um contexto vazio, antes dos guards.
  - Vazio quer dizer GUCs vazios: o banco nega as tabelas com RLS.
  - Todo o resto da requisição roda dentro dele: os outros ganchos, os guards, os interceptors e a rota.
  - A leitura do corpo também fica dentro, porque o Fastify 5 a embrulha num `AsyncResource` próprio. Um teste com corpo grande, pela rede, confere isso.
- **O guard de login** grava quem pede com o `setRequestIdentity()`.
  - Ele só vale dentro de uma requisição e não aceita o papel `SYSTEM`.
  - Pode ser chamado mais de uma vez, para completar o que falta.
- **Fora de uma requisição,** o código escolhe um caminho explícito:

| Função | GUCs gravados | Para quê |
|---|---|---|
| `runAsSystem(fn)` | `platform_role = SYSTEM` | ler a lista de clínicas e gravar nas tabelas da plataforma |
| `runAsClinic(clinicId, fn)` | só `clinic_id` | tarefas agendadas, uma clínica de cada vez, vendo só ela, como alguém da clínica |
| `runAsUser(userId, fn)` | só `user_id` | antes do login: cadastro e aceite de convite |

- **Ids:** `userId`, `clinicId` e `supportAccessId` precisam ser UUID em minúsculas, como o banco gera.
  - Outro texto é recusado na hora. A mensagem não repete o valor, que pode ser um dado pessoal passado por engano.
  - Um UUID em maiúsculas também é recusado: as políticas comparam o id como texto, e ele não acharia nada, sem nenhum erro.

### Proxy (`prisma/rls-client.ts`)

O `PrismaService` devolve o cliente do Prisma embrulhado pelo `createRlsClient()`. Quem injeta o serviço escreve `prisma.modelo.findMany()` e `prisma.$transaction(...)` como sempre.

- **Operação de modelo:** vira `$transaction([GUCs, operação])`, na mesma conexão, e devolve só o resultado da operação.
- **`$transaction` interativa:** os GUCs são o primeiro comando do `tx`, antes do callback.
- **`$transaction` em lote:** os GUCs vão na frente, e as operações embrulhadas entram cruas, sem abrir uma transação dentro da outra.
- **SQL cru** (`$queryRaw`, `$executeRaw`, os `...Unsafe` e o `$queryRawTyped`): o mesmo das operações de modelo.
- **GUCs:** vão por parâmetro do `set_config(..., true)`, que vale só até o fim da transação. Nada passa para a próxima consulta da mesma conexão, nem depois de um erro.
- **Momento:** vale o contexto de quando a operação foi criada. Ela roda no primeiro `await`, uma vez só.
- **Sem contexto, recusa:** uma consulta fora de uma requisição e fora dos `runAs...()` falha com `MissingRlsContextError`, sem ir ao banco. Assim, uma tarefa que esqueceu o contexto falha à vista, em vez de "rodar e não achar nada".
- **`$extends`:** é recusado, porque criaria um cliente fora do proxy.
- **Métodos do `PrismaService`:** rodam no cliente original, sem o proxy. É o caso da conferência da subida.

### Catálogo (`prisma/rls-catalog.ts`)

- O `RLS_CATALOG` liga cada modelo do `schema.prisma` ao tipo da tabela: C, CC, CP, U, P, PO ou T, com as regras do modelo geral. O `RLS_TABLE_TYPES` descreve cada tipo.
- **Modelo novo:** o typecheck exige todos os modelos, então um modelo só compila depois de entrar no catálogo.
- **O que o proxy embrulha:** todos os modelos, menos os do tipo T (por token, antes do login), que passam direto. Um modelo que faltasse no catálogo seria embrulhado do mesmo jeito.
- **Três listas ao lado do catálogo:**
  - `RLS_KEY_COLUMNS`: a coluna do dono, quando não é a padrão do tipo (`clinicId` em C, CC e CP; `userId` em U). Na própria `Clinic`, é o `id`.
  - `RLS_OWN_RULES`: as tabelas com regra própria, no lugar da do tipo, com as políticas esperadas.
  - `INSERT_ONLY_MODELS`: as tabelas só de inclusão, como a auditoria.
- **Hoje** o catálogo e as listas estão vazios, porque o banco ainda não tem tabelas.

### Conferência do RLS (`prisma/rls-policies.ts` e `prisma/rls-check.ts`)

A política de cada tipo é criada no banco pela função `enable_rls()`, chamada na migration da tabela (doc do banco, seção 6). A conferência compara o banco com o catálogo.

- **`expectedPolicies(tipo, coluna)`:** as políticas que o `enable_rls()` cria, escritas como o Postgres as devolve no `pg_policies`. Elas são escritas à parte, e não copiadas da função: uma mudança só na função quebra a conferência.
- **`readRlsSnapshot(client, papel)`:** lê do banco as tabelas e visões do `public` (RLS, FORCE, colunas, gatilho de só inclusão e o que o papel da API pode gravar), as políticas, as chaves estrangeiras e as funções SECURITY DEFINER.
- **`findRlsProblems(retrato, regras)`:** devolve um problema por linha, ou nada. Aponta:
  - a tabela fora do `RLS_CATALOG`, e o modelo do catálogo sem tabela;
  - a tabela sem ENABLE ou sem FORCE;
  - a política diferente da do tipo (ou da regra própria), a RESTRICTIVE e a que vale só para um papel;
  - a falta da coluna do dono;
  - o tipo T com RLS ou com política;
  - uma tabela com `clinicId` nos tipos U, P ou PO;
  - a tabela só de inclusão sem o gatilho, ou com UPDATE, DELETE ou TRUNCATE para o papel da API (até UPDATE numa coluna só);
  - a visão sem `security_invoker` e a visão materializada, que passariam por cima do RLS;
  - a chave estrangeira entre tabelas da clínica que não leva o `clinicId` junto;
  - a função SECURITY DEFINER fora das extensões e fora do `ALLOWED_SECURITY_DEFINER`, que está vazio.
- **`catalogTableRules()`:** as regras do catálogo pelos nomes das tabelas no banco (o `@@map` do modelo, pelo `Prisma.dmmf`).
- A tabela `_prisma_migrations` fica de fora (`IGNORED_TABLES`).

### Custo

Cada consulta vira uma transação curta. No banco local, um `SELECT 1` em série foi de 0,3 a 0,4 ms para 1,1 a 1,3 ms, e 60 consultas ao mesmo tempo, com o pool de 10, levaram cerca de 0,2 s. A medição com o seed grande fica para a etapa de desempenho.

## 6. Comandos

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

## 7. Testes

### Unitários (`npm test`)

- **Onde ficam:** arquivos `*.spec.ts` ao lado do código, dentro de `src/`. Não dependem de banco.
- **Hoje:** 227 testes em 14 arquivos.
  - `config/port.spec.ts`: a porta padrão, os valores válidos e os recusados.
  - `config/env-file.spec.ts`: a leitura do `.env`, o ambiente que vale mais, o arquivo ausente.
  - `app.factory.spec.ts`: o prefixo `/api`, o 404 em JSON e a conferência do banco na subida (com o `checkAppRole` trocado por um falso).
  - `prisma/prisma.service.spec.ts`: o pool, a `DATABASE_URL` ausente ou inválida, as recusas da subida (com o `$queryRaw` falso) e o cliente entregue pelo proxy.
  - `prisma/rls-client.spec.ts`: o proxy sobre um cliente falso. Cobre cada caminho, os GUCs de cada contexto, o tipo T, a recusa sem contexto e o `$extends`.
  - `prisma/rls-catalog.spec.ts`: os tipos, o catálogo e os delegates embrulhados.
  - `prisma/rls-policies.spec.ts`: o texto esperado das políticas de cada tipo, a coluna do dono e as aspas das colunas.
  - `prisma/rls-check.spec.ts`: a conferência sobre retratos falsos do banco, com cada problema que ela aponta e os casos certos de cada tipo.
  - `common/context/request-context.spec.ts`: os `runAs...()`, o contexto da requisição, o `setRequestIdentity()` e os ids recusados.
  - `common/context/request-context.plugin.spec.ts`: o contexto em requisições de verdade, com um guard que grava a clínica. Inclui corpo grande, 25 requisições ao mesmo tempo e uma pela rede.
  - `database/app-role.spec.ts`, `database/database-url.spec.ts` e `database/connection-error.spec.ts`: o papel e os comandos dele, as URLs e as mensagens de conexão. Conferem também que nenhuma mensagem repete a senha.
  - `test/integration/test-database.spec.ts`: as travas do banco de teste.
- **Pacotes só em ESM:** no Node 22, o Jest não carrega ESM a partir de código CommonJS (só a partir do Node 24.9). Por isso o `jest.config.mjs` tem a lista `ESM_ONLY_PACKAGES`: os pacotes dela passam pelo ts-jest e viram CommonJS antes do teste.
  - Hoje a lista tem só o `path-to-regexp` 9, que o `@fastify/middie` usa por dentro do adaptador Fastify.
  - Um teste que falhe com "Must use import to load ES Module" pede o pacote nessa lista.
  - Ao subir para o Node 24.9 ou mais novo, a lista pode sair.
- **Espiões no `PrismaService`:** o serviço é o proxy, e os métodos da classe rodam no cliente original. O `jest.spyOn` fica no `PrismaService.prototype`, não na instância. Na instância, o espião some atrás do proxy.
- **`process.env` no Jest:** cada arquivo de teste tem uma cópia isolada. O `process.loadEnvFile` do Node grava no ambiente do processo, fora dessa cópia, por isso o projeto usa o `loadEnvFile()` próprio.

### Integração (`npm run test:int`)

- **Onde ficam:** arquivos `*.int-spec.ts` ao lado do código. Rodam no banco `daskclinic_test`, nunca no `daskclinic` (as travas estão na doc do banco).
- **Hoje:** 79 testes em 6 arquivos.
  - `prisma/init-migration.int-spec.ts`: as extensões, as funções dos GUCs lidas pelo papel dos testes, a busca sem acento num índice de trigramas, o gatilho das tabelas só de inclusão e os limites do papel.
  - `database/app-role.int-spec.ts`: os comandos do `db:role` rodados de verdade para um papel provisório, numa transação que volta atrás. Inclui a senha em SCRAM e o banco de teste fechado para PUBLIC.
  - `prisma/prisma.service.int-spec.ts`: a subida com o papel dos testes e as recusas (superusuário, BYPASSRLS, senha errada, banco fora do ar, banco que não existe).
  - `prisma/rls-client.int-spec.ts`: o proxy com o papel dos testes, por estes caminhos:
    - os GUCs de cada contexto, lidos pelas funções do banco;
    - a transação interativa, a em lote e o SQL cru;
    - nada passa de uma transação para outra, nem depois de um erro;
    - 30 consultas ao mesmo tempo, e requisições HTTP de verdade (com corpo e 20 ao mesmo tempo), cada uma com a sua clínica;
    - a recusa sem contexto.
  - `prisma/rls-policies.int-spec.ts`: o isolamento de verdade. Cria uma tabela provisória de cada tipo, com o `enable_rls()`, e lê, altera, apaga e inclui com o papel dos testes em 9 contextos (sem login, clínica A, clínica B, "ver como", SUPER_ADMIN, ATTENDANT, SYSTEM, `runAsClinic` e `runAsUser`). Também confere:
    - que ninguém passa a própria linha para outro dono;
    - que o dono da tabela também passa pelo RLS (FORCE);
    - as recusas do `enable_rls()`, e que ele pode rodar de novo;
    - o `make_insert_only()`, também depois de rodar de novo as permissões do `db:role`;
    - que o papel da API não roda as duas funções.
  - `prisma/rls-catalog.int-spec.ts`: a conferência no banco de teste, com todas as migrations, sem problemas. Com tabelas provisórias, prova que ela acha cada erro, e que a chave estrangeira com o `clinicId` recusa a ligação com outra clínica.
- A configuração está no `jest.int.config.mjs`: a mesma dos unitários, com o `setup-env.ts` e até 60 s por teste.

## 8. Convenções

- TypeScript estrito (`strict: true`). A exceção é `strictPropertyInitialization: false`, como no padrão do NestJS, porque os DTOs são preenchidos pelo `class-transformer`.
- Nomes em inglês; comentários e mensagens em português.
- **Toda consulta ao banco roda num contexto:** numa requisição ou dentro de um `runAs...()` (seção 5).
- **Modelo novo:** entra no `RLS_CATALOG`, e a migration chama o `enable_rls()` com o tipo. A chave estrangeira para outra tabela da clínica leva o `clinicId` junto. O teste `rls-catalog.int-spec.ts` aponta o que faltar.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Nos testes (`*.spec.ts` e `*.int-spec.ts`), as regras de "unsafe" e `any` do typescript-eslint ficam desligadas, porque os mocks esbarram nelas sem risco real.
- **Segredos:** nenhuma mensagem, log ou erro repete uma URL do banco ou uma senha. Os scripts mostram só o host, a porta e o nome do banco.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).

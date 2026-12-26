# DaskClinic API · documentação técnica do backend

> Atualizada em 22/12/2026. Cobre a pasta `backend/`. Esta doc cresce junto com o código: cada mudança no backend atualiza a seção da área que mudou. O banco (papéis, extensões, funções, migrations e banco de teste) está na [`banco-de-dados-documentacao-tecnica.md`](../database/banco-de-dados-documentacao-tecnica.md).

## 1. Visão geral

A API da DaskClinic serve o front (`frontend/`) e, mais tarde, o link público das clínicas. Hoje ela tem a base:
- confere o ambiente na subida e recusa um `.env` errado com a lista de todos os problemas (seção 4);
- sobe e responde sob o prefixo `/api`, com as datas em UTC;
- conecta no PostgreSQL pelo Prisma e confere a conexão e o papel na subida;
- diz ao banco, em cada consulta, quem pede e de qual clínica, pelo contexto da requisição e o proxy do RLS (seção 5);
- responde todo erro num formato comum, com código, mensagem em português, horário e o ID da requisição, e guarda as falhas inesperadas no registro de erros (seção 6);
- escreve o log pelo pino, sem cookies, senhas nem a query string (seção 7);
- tem a conferência de saúde e o ping (seção 8);
- manda os cabeçalhos de segurança, só libera o front no CORS, limita as tentativas e recebe os avisos de CSP (seção 9);
- tem o login, com 2FA, sessões, recuperação de senha, troca de clínica e a guarda de permissões (seção 10);
- registra na auditoria as entradas e as mudanças de segurança das contas (seção 10);
- tem o comando dos dados de exemplo, com as clínicas e as contas (seção 11);
- tem a checagem e os testes prontos, unitários e de integração.

As tabelas estão na doc do banco, seção 7. Ainda não há rotas de negócio, e a auditoria dos acessos ainda não existe.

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
| nestjs-pino + pino + pino-http | 5.3 + 10 + 11 | log das requisições e do Nest. O `pino-pretty` 13 deixa o log legível no desenvolvimento |
| class-validator + class-transformer | 0.15 + 0.5 | validação dos corpos (DTOs) pelo `ValidationPipe` global |
| `@fastify/helmet` | 13 | cabeçalhos de segurança. O CORS usa o `@fastify/cors`, que vem com o adaptador do Nest |
| `@nestjs/jwt` | 11 | assina e confere os tokens de acesso (HS256) |
| `@fastify/cookie` | 11 | lê e grava os cookies da sessão |
| bcrypt | 6 | o hash das senhas |
| otpauth + qrcode | 9 + 1 | os códigos do 2FA e o QR code |
| tsx | 4 | roda os scripts em TypeScript (`setup`, `seed`, `secrets`, `db:role` e o preparo do banco de teste) |
| ESLint + typescript-eslint | 10 + 8 | regras com checagem de tipos |
| Prettier | 3 | aspas simples e vírgula no fim |

O `overrides` do `package.json` força o `effect` `^3.22.6`, por causa de uma falha alta no 3.20.0 que o CLI do Prisma traz, e o `mysql2` `^3.27.0`, pelo mesmo motivo (o 3.24.4). Os detalhes estão na doc do banco.

## 3. Estrutura de pastas

```
backend/
├── src/
│   ├── main.ts                 # carrega o .env, confere o ambiente, fixa o UTC e sobe a API
│   ├── app.factory.ts          # createApp(), configureApp() e createFastifyAdapter()
│   ├── app.module.ts           # módulo raiz; cada área entra como um módulo próprio
│   ├── cli/
│   │   ├── db-role.ts          # npm run db:role: cria ou atualiza o papel daskclinic_app
│   │   ├── setup.ts            # npm run setup: a entrada do comando
│   │   ├── run-setup.ts        # runSetup(): o .env, o papel e as migrations
│   │   ├── secrets.ts          # npm run secrets: mostra as chaves que faltam no .env
│   │   └── seed.ts             # npm run seed: a entrada do comando
│   ├── common/
│   │   ├── context/
│   │   │   ├── request-context.ts        # o contexto do RLS: runAs...(), setRequestIdentity()
│   │   │   └── request-context.plugin.ts # gancho do Fastify que abre o contexto em toda requisição
│   │   ├── errors/
│   │   │   ├── error-codes.ts            # ErrorCode e as mensagens padrão de cada status
│   │   │   ├── domain.exception.ts       # DomainException: a recusa da regra de negócio
│   │   │   ├── field-error.ts            # fieldError() e fieldErrors(): a recusa de um campo, ou de vários, no formato dos DTOs
│   │   │   ├── describe-exception.ts     # traduz qualquer erro em status, código e mensagem
│   │   │   └── api-exception.filter.ts   # o filtro global: formato comum, log e registro
│   │   ├── logging/
│   │   │   ├── logger-options.ts         # as opções do pino
│   │   │   ├── request-id.ts             # o X-Request-Id de cada requisição
│   │   │   ├── scrub-pii.ts              # tira e-mail, CPF, telefone e tokens de um texto
│   │   │   └── error-for-log.ts          # a mensagem e o stack de um erro, sem dados pessoais
│   │   ├── access/             # as marcas de quem entra em cada rota
│   │   ├── crypto/             # a cifra do segredo do 2FA e os hashes
│   │   ├── images/             # o envio de imagens: leitura, tipo, metadados e resposta (seção 9)
│   │   ├── utils/              # o aparelho pelo user-agent, as horas no fuso da clínica e as tarefas em segundo plano
│   │   ├── security/
│   │   │   └── security-headers.ts       # o helmet e o CORS
│   │   └── validation/
│   │       ├── validation-pipe.ts        # o ValidationPipe global
│   │       └── validation-messages.ts    # as mensagens do class-validator em português
│   ├── config/
│   │   ├── env-file.ts         # loadEnvFile(): lê o .env sem passar por cima do ambiente
│   │   ├── auth-config.ts      # as chaves e os opcionais do login e dos e-mails
│   │   ├── secrets.ts          # missingSecrets(): sorteia as chaves que faltam
│   │   ├── env.validation.ts   # validateEnv(): confere o ambiente inteiro na subida
│   │   ├── cors-origins.ts     # corsOrigins(): lê e confere o CORS_ORIGIN
│   │   ├── trust-proxy.ts      # trustedProxies(): lê e confere o TRUST_PROXY
│   │   ├── timezone.ts         # o fuso da API, sempre UTC
│   │   ├── app-version.ts      # a versão da API, para o registro de erros
│   │   └── port.ts             # resolvePort(): lê e valida PORT
│   ├── database/
│   │   ├── app-role.ts         # o papel da API: nome, conferência e comandos de criação
│   │   ├── apply-app-role.ts   # applyAppRole(): cria ou atualiza o papel no banco
│   │   ├── connection-error.ts # mensagens em português para as falhas de conexão
│   │   ├── database-url.ts     # leitura e comparação das URLs do Postgres
│   │   └── run-migrations.ts   # runMigrations(): o prisma migrate deploy
│   ├── modules/
│   │   ├── audit/              # a auditoria da clínica e a da plataforma (seção 10)
│   │   ├── auth/               # login, sessões, senha e 2FA (seção 10)
│   │   ├── notifications/      # os avisos do sino e o tempo real (seção 10)
│   │   ├── permissions/        # a matriz de permissões
│   │   ├── team/               # a equipe, os convites e as vagas (seção 10)
│   │   ├── clinic-settings/    # os dados, o logo, os horários e os parâmetros da clínica (seção 10)
│   │   ├── services/           # o catálogo de serviços, o protocolo e as categorias (seção 10)
│   │   ├── professionals/      # quem atende: o perfil, a grade e a versão própria do protocolo (seção 10)
│   │   ├── patients/           # o cadastro de pacientes, a busca, a lista e as etiquetas (seção 10)
│   │   ├── storage/            # os arquivos em disco e a cota (seção 10)
│   │   ├── subscription/       # a situação da assinatura e o Meu plano (seção 10)
│   │   ├── tasks/              # as tarefas agendadas (seção 10)
│   │   ├── platform/           # o painel: clínicas, preços e documentos (seção 10)
│   │   ├── prices/             # os preços públicos e a mudança de preço de cada clínica
│   │   ├── email/              # envio pelo Resend, registro e avisos de entrega
│   │   ├── csp-report/         # POST /api/csp-report: os bloqueios da CSP do front
│   │   ├── rate-limit/         # o limite geral, o @RateLimit() e o registro das recusas
│   │   ├── error-log/          # ErrorLogService e POST /api/client-errors: as falhas da API e do front no banco
│   │   └── health/             # /api/health, /api/health/live e /api/ping
│   ├── prisma/
│   │   ├── schema.prisma       # esquema do banco (contas, clínicas, avisos, e-mails, registro de erros e segurança HTTP)
│   │   ├── migrations/         # migrations em SQL
│   │   ├── prisma.module.ts    # PrismaModule global
│   │   ├── prisma.service.ts   # PrismaService: pool, conferência na subida, desligamento e o proxy
│   │   ├── rls-client.ts       # createRlsClient(): o proxy que grava os GUCs do RLS
│   │   ├── rls-catalog.ts      # RLS_CATALOG: cada modelo e o tipo da sua tabela
│   │   ├── rls-policies.ts     # expectedPolicies(): o texto da política de cada tipo
│   │   └── rls-check.ts        # findRlsProblems(): a conferência do RLS no banco
│   ├── seed/
│   │   ├── seed-parts.ts       # SEED_PARTS: as partes dos dados de exemplo, em ordem
│   │   ├── parts/accounts.ts   # as clínicas e as contas de exemplo
│   │   ├── parts/clinic-settings.ts # os dados e os horários das clínicas de exemplo
│   │   ├── parts/services.ts   # o catálogo da Clínica Modelo e as categorias de todas
│   │   ├── parts/professionals.ts # os perfis, as grades e os serviços de quem atende
│   │   ├── parts/patients.ts   # os pacientes das telas e as etiquetas de todas as clínicas
│   │   ├── parts/notifications.ts # os avisos de exemplo de cada conta
│   │   ├── seed-part.ts        # o formato de uma parte
│   │   ├── seed-id.ts          # seedId(): o id fixo de um dado de exemplo
│   │   ├── seed-target.ts      # assertSeedTarget(): só banco local, fora de produção
│   │   └── run-seed.ts         # runSeed(): confere o banco e roda as partes
│   └── test/
│       ├── auth/               # o banco falso e o navegador dos testes do login
│       ├── api/                # a API de teste: npm run start:test e os testes pela rede
│       └── integration/        # preparo e ajudantes dos testes de integração
├── .env.example                # modelo do .env (o .env fica fora do git)
├── prisma.config.ts            # configuração do CLI do Prisma (usa a DIRECT_URL)
├── jest.config.mjs             # Jest dos testes unitários (ver seção 12)
├── jest.global-setup.mjs       # põe os testes em UTC, como a API
├── jest.int.config.mjs         # Jest dos testes de integração
├── eslint.config.mjs
├── nest-cli.json
├── tsconfig.json               # TypeScript estrito, usado pelo typecheck e pelo ESLint
└── tsconfig.build.json         # o mesmo, sem os testes, usado pelo build
```

## 4. Subida

1. **`.env`:** o `main.ts` carrega o `backend/.env` com o `loadEnvFile()`. O que já está no ambiente vale mais: `PORT=3012` no terminal ganha do `PORT` do arquivo.
2. **Ambiente:** o `validateEnv()` confere tudo antes de qualquer conexão. Ele junta os problemas e recusa a subida com a lista inteira ("Configuração inválida no ambiente da API"), para o `.env` ser acertado de uma vez. Nenhuma mensagem repete uma URL.

| Variável | Regra |
|---|---|
| `PORT` | inteiro de 1 a 65535; sem ela, **3002** |
| `DATABASE_URL` | obrigatória, URL `postgresql://` com o nome do banco |
| `NODE_ENV` | `development` (padrão, também quando vazia), `test` ou `production` |
| `LOG_LEVEL` | um nível do pino (`fatal` a `trace`, ou `silent`); sem ela, `info` (`silent` com `NODE_ENV=test`) |
| `DATABASE_POOL_MAX`, `DATABASE_STATEMENT_TIMEOUT_MS`, `HEALTH_HEAP_LIMIT_MB` | opcionais; inteiros maiores que zero |
| `CORS_ORIGIN` | os endereços do front, separados por vírgula, sem caminho nem barra no fim. `*` é recusado. Vazia, vale `http://localhost:5173`; em `production`, é obrigatória |
| `TRUST_PROXY` | `false`, ou os IPs e faixas (CIDR) do proxy. `true`, número de saltos e `/0` são recusados. Vazia, vale `false`; em `production`, é obrigatória |
| `RATE_LIMIT_PER_MINUTE` | opcional, inteiro maior que zero; sem ela, 300 |
| `APP_VERSION` | opcional, até 40 caracteres; sem ela, a versão do `package.json` |
| `UPLOADS_DIR` | opcional; a pasta dos arquivos enviados. Sem ela, `uploads/` onde a API roda (`backend/uploads`, fora do git). Um caminho relativo conta dali, e um arquivo com esse nome recusa a subida |
| `TZ` | vazia, `UTC` ou `Etc/UTC`. Outro fuso recusa a subida |

3. **Fuso:** o `applyAppTimeZone()` fixa `TZ=UTC` no processo. A API grava e devolve as datas em UTC, e cada clínica as vê no próprio fuso, no front. O banco também fica em UTC (doc do banco, seção 2).
4. **Aplicação:** o `createApp()` cria a API sobre o Fastify, pelo `createFastifyAdapter()`, e chama o `configureApp()`, que liga, nesta ordem:
   - o prefixo `/api` em todas as rotas;
   - o `X-Request-Id` em toda resposta (seção 7);
   - o gancho que abre o contexto do RLS em toda requisição;
   - os cabeçalhos de segurança, o CORS, o limite geral de tentativas, o leitor dos avisos de CSP e o das imagens (seção 9);
   - o `ValidationPipe` global (seção 6);
   - o filtro global de erros (seção 6).
   O `createFastifyAdapter()` também dá até 120 s para um pedido chegar inteiro (`requestTimeout`), o que corta quem segura a conexão mandando os dados devagar.
   O `createApp()` não abre a porta: os testes usam a mesma função e mandam as requisições por `inject`. Ele cria a API com `bufferLogs` e liga o log do pino logo depois, para as linhas da subida saírem no mesmo formato das requisições.
   - O `main.ts` passa `abortOnError: false`, para um erro na subida chegar à mensagem final em vez de encerrar o processo com `abort`.
5. **Banco:** o `PrismaModule` é global, e o `PrismaService` confere a conexão no `onModuleInit`.
   - A conexão abre a sessão em UTC (`-c timezone=UTC`, pelo `withUtcSession()`), somada ao que a URL já pedir.
   - Ele lê `rolsuper` e `rolbypassrls` do papel conectado. Se o papel for superusuário ou tiver BYPASSRLS, a API não sobe, em nenhum ambiente: "A API não sobe sem o RLS: ...".
   - Sem conexão, a API não sobe e diz o motivo em português, pelo `describeConnectionError()`: Postgres fora do ar (com o host e a porta), servidor não encontrado, senha recusada, banco que não existe, papel sem permissão, excesso de conexões.
   - O texto do Postgres local não é usado, porque chega com os acentos quebrados. Um caso desconhecido mostra o texto original, sem o cabeçalho do Prisma.
   - A conferência roda no cliente original, sem o proxy do RLS, porque a subida acontece fora de qualquer contexto.
6. **Escuta:** o `listen` sem `host` faz o Fastify escutar só em `localhost` (`::1` e `127.0.0.1`). A primeira versão roda apenas na máquina de quem desenvolve ou testa.
7. **Erro na subida:** o `Logger.flush()` escreve o que o `bufferLogs` guardou, e o processo registra só a mensagem do erro, nunca o objeto (que pode trazer a URL com a senha), e sai com o código 1.
   - Com a porta ocupada, o Nest também registra o `EADDRINUSE`, então o erro aparece duas vezes.
   - Atenção: o "Nest application successfully started" sai antes do `listen`. Ele não quer dizer que a porta abriu.
8. **Desligamento:** o `enableShutdownHooks()` faz o `PrismaService` fechar o pool quando a API para.

Outros comportamentos:
- O corpo das requisições segue o limite padrão do Fastify: 1 MB, com resposta 413. As imagens têm um leitor próprio (seção 9). O Fastify responde e fecha a conexão de propósito (`connection: close`), sem ler o resto. Um cliente como o curl lê o 413; o Chrome, que ainda está enviando, vê só a queda ("Failed to fetch"). Por isso, o cliente da API do front confere o tamanho antes de mandar.
- Os horários do log saem em UTC, como as datas da API.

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
- **Quatro listas ao lado do catálogo:**
  - `RLS_KEY_COLUMNS`: a coluna do dono, quando não é a padrão do tipo (`clinicId` em C, CC e CP; `userId` em U). Na própria `Clinic`, é o `id`.
  - `RLS_OWN_RULES`: as tabelas com regra própria, no lugar da do tipo, com as políticas esperadas.
  - `INSERT_ONLY_MODELS`: as tabelas só de inclusão, como a auditoria.
  - `PERSONAL_BY_CLINIC`: as tabelas do tipo U com `clinicId`, como o `Notification`. O RLS separa por pessoa, e a clínica é um filtro da consulta.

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
  - uma tabela com `clinicId` nos tipos U ou P, fora do `PERSONAL_BY_CLINIC`. No PO, a coluna é aceita: só a plataforma lê, e o `clinicId` ali só anota de qual clínica veio o caso, como no registro de erros;
  - a tabela só de inclusão sem o gatilho, ou com UPDATE, DELETE ou TRUNCATE para o papel da API (até UPDATE numa coluna só);
  - a visão sem `security_invoker` e a visão materializada, que passariam por cima do RLS;
  - a chave estrangeira entre tabelas da clínica que não leva o `clinicId` junto;
  - a função SECURITY DEFINER fora das extensões e fora do `ALLOWED_SECURITY_DEFINER`.
- **`catalogTableRules()`:** as regras do catálogo pelos nomes das tabelas no banco (o `@@map` do modelo, pelo `Prisma.dmmf`).
- A tabela `_prisma_migrations` fica de fora (`IGNORED_TABLES`).

### Custo

Cada consulta vira uma transação curta. No banco local, um `SELECT 1` em série foi de 0,3 a 0,4 ms para 1,1 a 1,3 ms, e 60 consultas ao mesmo tempo, com o pool de 10, levaram cerca de 0,2 s. A medição com o seed grande fica para a etapa de desempenho.

## 6. Erros e registro de erros

### Formato comum

Toda resposta de erro tem o mesmo corpo, montado pelo `ApiExceptionFilter` (`@Catch()` global):

```json
{
  "error": { "code": "NOT_FOUND", "message": "Endereço não encontrado na API.", "details": null },
  "statusCode": 404,
  "path": "/api/pacientes",
  "timestamp": "2026-12-21T20:25:17.423Z",
  "requestId": "0f8c2a6e-4b1d-4c3a-9e2f-123456789abc"
}
```

- **`path`:** sem a query string, que pode trazer dado pessoal.
- **`timestamp`:** em UTC (ISO 8601, com `Z`). O front mostra no fuso da clínica.
- **`requestId`:** o mesmo do cabeçalho `X-Request-Id` (seção 7).
- **`code`:** um dos `ErrorCode` (`common/errors/error-codes.ts`): `VALIDATION_ERROR`, `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `ALREADY_EXISTS`, `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `RATE_LIMITED`, `INTERNAL_ERROR` e `SERVICE_UNAVAILABLE`.

### Como cada erro vira resposta (`describeException()`)

- **`DomainException`:** a recusa da regra de negócio. Leva o código, a mensagem em português, os detalhes e, se quiser, o status. É a única exceção cuja mensagem chega ao cliente como veio.
- **Outras `HttpException` do Nest:** saem com a mensagem padrão do status, em português. O texto em inglês do Nest nunca chega ao cliente. Três casos têm texto próprio: a rota que não existe ("Endereço não encontrado na API."), o id que não é UUID no `ParseUUIDPipe` ("Identificador inválido.") e o JSON quebrado ou vazio.
- **Erros do Prisma:** P2002 vira 409 `ALREADY_EXISTS`, com os campos em `details.fields`. P2025 vira 404, P2003 vira 409 e P2000 e P2020 viram 400. Os outros códigos viram 500.
  - No Prisma 7 com o adaptador do pg, o P2002 traz só o nome do índice. Os campos saem do nome padrão do Prisma (`<Tabela>_<campo>_<campo>_key`, pelo `fieldsFromIndexName()`). Um índice com nome próprio, ou cortado no teto de 63 caracteres do Postgres, sai sem os campos.
- **Erros do Fastify antes da rota:** 413 (corpo grande), 415 (tipo de conteúdo que a API não lê) e 400 (JSON quebrado, JSON vazio, `Content-Length` inválido). Saem com o status deles e a mensagem em português.
  - A URL com um `%` inválido (`/api/%FF`) é recusada pelo Fastify antes de qualquer gancho. O `frameworkErrors` do adaptador manda ela pelo mesmo formato, com o `X-Request-Id`. Ela não entra no log por requisição.
- **Qualquer outro erro:** 500 `INTERNAL_ERROR`, com a mensagem genérica. O detalhe fica só no servidor.

### Falha inesperada

São os 5xx, menos o 503 `SERVICE_UNAVAILABLE`, que é uma recusa esperada (como a saúde com o banco fora).

- **Log:** uma linha de erro (`[Erros] GET /api/rota → 500: mensagem`), com o stack, sem e-mail, CPF, CNPJ, telefone, sequências longas de dígitos nem tokens (`scrubPii()`).
- **Registro de erros:** o `ErrorLogService.record()` grava o caso no banco, sem esperar (a resposta não atrasa). Os 4xx não vão para o registro.

### Registro de erros (`modules/error-log/`)

- **Grupo:** o mesmo erro soma numa linha só do `ErrorLog`, pela chave método + rota + status + hash da mensagem.
  - A rota é normalizada: UUIDs e trechos só de números viram `:id`, e a query sai (`normalizeEndpoint()`).
  - A mensagem já vai sem dados pessoais, então o mesmo erro com e-mails diferentes soma junto.
- **Por hora:** o `ErrorLogHourly` conta os casos de cada hora (UTC), para o gráfico do painel.
- **Por pessoa:** o `ErrorLogUser` conta os casos de cada pessoa atingida, em cada clínica. Sem clínica (antes de escolher uma), conta numa linha só. Sem pessoa (antes do login), não há linha.
- **Versão:** a primeira, a última e a da reabertura vêm do `APP_VERSION`, ou da versão do `package.json`.
- **Reabertura:** o erro marcado como resolvido que volta é reaberto sozinho, com a hora e a versão.
- **Uma instrução só:** as três gravações vão num único SQL, com `ON CONFLICT`, rodado como o sistema (`runAsSystem`). As tabelas são do tipo PO.
- **Tetos:** método 8, rota 300, mensagem 500, stack 8000 e ID 64 caracteres, os das colunas.
- **Nunca lança:** uma falha ao gravar vira só um aviso no log ("Não foi possível gravar o erro no registro de erros: ..."). O erro original segue respondido.
- A tela que lê o registro (RF-ADM-09) vem com o painel da plataforma.

### Erros do front (`POST /api/client-errors`)

- **Corpo:** `{ message, stack?, path, kind }`. O `kind` é `screen` (a moldura ficou de pé), `page` (a página inteira) ou `loose` (não derrubou nada). Responde 204.
- **Pública,** porque a tela que quebrou pode estar fora do login, e com limite de 30 por minuto de cada IP.
- **No registro:** método `FRONT` e status 0, com a pessoa e a clínica do contexto. Vai também uma linha de erro para o log.
- **Código:** o que a pessoa vê na tela chega no `X-Request-Id`. O registro guarda só o último de cada erro (`lastRequestId`); os anteriores se acham no log.
- **Sem dados pessoais:** mensagem e pilha passam pelo `scrubPii()`, e o caminho troca ids e tokens por `:id` (`maskPathIds()`, em `common/logging/mask-path.ts`, também usado no aviso de CSP).

### Validação

O `ValidationPipe` global (`createValidationPipe()`) vale para todo DTO com o `class-validator`:
- `whitelist` e `forbidNonWhitelisted`: um campo fora do DTO recusa o envio ("Campo não permitido.");
- `transform`: o corpo chega como a classe do DTO, com os tipos dela. Um número em texto não passa como número;
- a recusa é um 400 `VALIDATION_ERROR` com `details.fields` (campo → mensagens, também os aninhados, como `itens.0.quantidade`) e `details.validation` (a lista plana). A mensagem do topo é a primeira, com o campo;
- as mensagens do `class-validator` saem em português (`translateValidationMessage()`). A mensagem própria do DTO passa como veio.

## 7. Log e ID da requisição

- **pino** (`nestjs-pino`), ligado no `AppModule` pelo `forRootAsync`, para ler o ambiente depois do `.env`. O Nest também escreve por ele.
- **Formato:** em `development` (ou `NODE_ENV` vazia), uma linha legível por evento, pelo `pino-pretty`. Em `production` e `test`, JSON.
- **Uma linha por requisição,** com o nível pelo status: `info` até 3xx, `warn` nos 4xx, `error` nos 5xx.
  - A query string e os parâmetros ficam fora (`urlForLog()`).
  - Os cabeçalhos `authorization`, `cookie`, `x-csrf-token` e `set-cookie` aparecem como `[Redacted]`.
  - A saúde e o ping ficam fora, para não encher o log.
- **`X-Request-Id`:** toda resposta leva o cabeçalho, também os erros e o 404.
  - Um `X-Request-Id` que chega é aceito só se for seguro: até 64 letras, números, `.`, `_` e `-`. Fora disso, a API gera um UUID.
  - O mesmo ID vai na linha do log, no corpo do erro e no registro de erros (`lastRequestId`). Com ele, um print do usuário leva à linha certa.

## 8. Saúde

| Rota | Resposta | Para quê |
|---|---|---|
| `GET /api/health` | 200 `{ status: "ok", checks: { database, memory } }`; 503 no formato comum quando o banco não responde ou a memória passa do teto | monitor externo e o painel da plataforma |
| `GET /api/health/live` | 200 `{ status: "ok", uptimeSeconds }`, sem ir ao banco | saber se o processo responde |
| `GET /api/ping` | 200 `{ ok: true, db: "up" ou "down", timestamp }`, sempre | o front saber se a API está no ar |

- **Banco:** um `SELECT 1` como o sistema, com teto de 2 s. O resultado vale por 3 s, e só uma conferência roda por vez: muitas chamadas ao mesmo tempo fazem uma consulta só.
- **Memória:** o heap usado contra o `HEALTH_HEAP_LIMIT_MB` (padrão 1024).
- **Sem números:** as rotas são públicas, então não mostram o uso de memória nem a versão.
- **Log:** a queda do banco gera um aviso, e a volta, uma linha de informação (`[Saúde]`), uma vez por mudança.
- Sem o `@nestjs/terminus`: as duas conferências cabem num serviço curto.

## 9. Segurança HTTP

### Cabeçalhos (`common/security/security-headers.ts`)

O `@fastify/helmet` põe os cabeçalhos em toda resposta, também nos erros e no 429:
- **CSP da API:** `default-src 'none'`, sem formulário, sem `base` e sem iframe. A API só serve dados. A CSP das telas fica no servidor do front (doc do front).
- **`Cross-Origin-Resource-Policy: same-site`:** o front fica em outra porta, ou em outro subdomínio, do mesmo site. O `same-origin`, padrão do helmet, bloquearia uma imagem da API na tela.
- **`Strict-Transport-Security`:** um ano, só em `production`, onde há HTTPS.
- Também vão `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff` e `Referrer-Policy: no-referrer`.
- A URL com `%` inválido é recusada pelo Fastify antes dos ganchos, então sai sem estes cabeçalhos.

### CORS

- Lista fechada, do `CORS_ORIGIN`, com cookie (`credentials`). Uma origem de fora recebe a resposta sem a liberação, e o navegador não a entrega à página. Isso não vira erro 500.
- O front pode mandar `Content-Type`, `X-Request-Id`, `X-CSRF-Token` e `X-Idle`, e lê `X-Request-Id` e `Retry-After`. Um cabeçalho novo do front entra no `allowedHeaders`.
- O CORS não impede que o pedido de fora chegue à rota. Quem protege as gravações é o CSRF (seção 10).
- O navegador guarda o preflight por 10 minutos.

### Limite de tentativas (`modules/rate-limit/`)

- **Limite geral:** 300 pedidos por minuto de cada IP, somando todas as rotas (`RATE_LIMIT_PER_MINUTE`). É um gancho do Fastify, antes dos guards e da leitura do corpo, e vale também para endereços que não existem. A saúde, o ping e o preflight ficam de fora.
- **Limite de uma rota:** o decorator `@RateLimit()`, na rota ou no controller. Soma-se ao geral.

```ts
@RateLimit({ name: 'entrar', limit: 10, windowSeconds: 60, extra: (request) => emailDoPedido(request) })
```

  - `by`: `'ip'` (padrão) ou `'user'`, a pessoa logada. Para contar a pessoa, o guard de login precisa rodar antes do `RateLimitGuard`: o módulo dele entra antes do `RateLimitModule` no `AppModule`.
  - `extra`: separa o contador por um dado do pedido, como o e-mail. Fica só na memória, e não vai para o registro.
- **Num serviço:** `RateLimitService.enforce(regra, alvo)` conta uma tentativa, e o `reset()` zera (o login que deu certo).
- **429:** formato comum, código `RATE_LIMITED`, com a espera em `details.retryInSeconds` e no cabeçalho `Retry-After`.
- **Contadores:** janela fixa, na memória do processo, com teto de 50 mil. Reiniciar a API zera tudo, e cada instância conta os seus.
- **IP:** o IPv6 conta pela rede `/64` (`clientAddress()`), porque uma casa recebe a rede toda. Na sessão e na auditoria fica o endereço inteiro (`fullAddress()`). O `X-Forwarded-For` só vale quando quem conecta está no `TRUST_PROXY`.
- **Registro (`RateLimitHit`):** as recusas somam na memória e vão para o banco a cada 30 s e no desligamento. Uma linha por hora, regra, método, rota e IP ou pessoa. A rota é a declarada, e não o caminho pedido. Sem banco, as recusas esperam a próxima gravação, até 5 mil linhas.

### Envio de imagens (`common/images/`)

- **Como chega:** o corpo do pedido é a própria imagem, com `Content-Type` `image/png` ou `image/jpeg`, e só num `PUT`. Nas outras rotas, a resposta é 415. O controller a recebe com o `@UploadedImage()`.
- **Limite:** o leitor guarda até 2 MB e lê o resto sem guardar, para o navegador receber o `FILE_TOO_LARGE` (413), e não uma queda da conexão. Cada rota tem o próprio limite: 2 MB no logo e 1 MB na foto da conta.
- **Tipo:** vem dos primeiros bytes, no `acceptImage()`, e não do cabeçalho. O que não é um PNG ou um JPEG inteiro dá `FILE_TYPE_INVALID`.
- **Metadados:** o `stripJpegMetadata()` tira o EXIF, o XMP, o IPTC e os comentários do JPEG, sem recomprimir. Só a orientação volta. Do PNG, o `stripPngMetadata()` tira os textos, o EXIF, a data e o que vem depois do fim da imagem.
- **Resposta:** o `imageResponse()` manda `nosniff`, `Cross-Origin-Resource-Policy: same-site` e cache `private`. Com a versão certa no `?v=`, o navegador guarda por 1 dia; sem ela, confere a cada vez.

### Avisos de CSP (`modules/csp-report/`)

- **`POST /api/csp-report`:** pública. Recebe o `application/csp-report` que o navegador manda sozinho pelo `report-uri`. Responde 204 mesmo a um aviso que não serve. Limites: 16 KB e 60 por minuto de cada IP.
- **Grava no `CspViolation`** só os avisos das páginas do `CORS_ORIGIN`, agrupados por página, diretiva, bloqueio e modo.
- **Sem dados da pessoa:** os endereços ficam sem a query, com os ids e tokens trocados por `:id`. O navegador, a página anterior e o trecho do código não são guardados.
- **Ignora** os bloqueios causados por extensões do navegador, e o conteúdo embutido por um script que não é do nosso endereço. Um antivírus como o Kaspersky injeta o script dele na página, e a CSP bloqueia os estilos que ele embute. Nessas máquinas, os erros continuam no console.

As duas tabelas ainda não têm limpeza automática nem tela.

## 10. Login, sessões e permissões

### Quem entra em cada rota (`common/access/access.decorators.ts`)

Toda rota diz quem entra. Uma rota sem marca responde 500, e um teste confere todas.

| Marca | Quem entra |
|---|---|
| `@Public()` | qualquer um. Com `identify`, a rota sabe quem está logado, sem exigir; com `anyOrigin`, aceita gravação sem a origem do front |
| `@LoggedIn()` | quem tem sessão. As pendências aceitas (`CHANGE_PASSWORD`, `SETUP_TWO_FACTOR`, `CHOOSE_CLINIC`, `CLINIC_BLOCKED`, `ACCEPT_LEGAL`) são ditas na rota |
| `@RequirePermission(chave, mínimo)` | quem tem a permissão na clínica ativa. O mínimo padrão é `OWN`: "só consulta" e "pede ao dono" não passam |
| `@PlatformOnly(papel)` | a equipe da plataforma |
| `@SupportOnly()` | quem está num acesso de suporte: os controles dele |
| `@ClosedInSupport()` | não muda quem entra: a gravação nunca funciona no acesso de suporte, nem com as alterações liberadas |
| `@WorksInReadOnly()` | não muda quem entra: deixa a gravação funcionar com a clínica em somente leitura |

O `AccessGuard` roda antes do `RateLimitGuard`. Ele confere o token, lê a sessão no banco e grava quem pede no contexto do RLS. Com uma pendência, o banco também nega os dados da clínica.

### Permissões (`modules/permissions/`)

- `permission-catalog.ts` tem as 59 linhas da matriz 3.3 da especificação, cada uma com a chave e o nível de cada papel. Um teste lê a especificação e compara linha a linha.
- Níveis, em ordem: `NONE`, `VIEW`, `ASK`, `OWN`, `LIMITED` e `ALL`. O `permissionsOf()` devolve o nível de cada chave para um vínculo.

### Sessão

- **Cookies:** `dc_access` (`/api`) e `dc_refresh` (`/api/auth`), os dois `HttpOnly` e `SameSite=Strict`, e `Secure` quando o front usa HTTPS. O JavaScript não os lê.
- **Validade:** com "manter conectado", 7 dias a contar do último uso. Sem ele, o cookie some ao fechar o navegador, e a sessão vence com 12 horas sem uso.
- **O que conta como uso:** um pedido de quem está mexendo no sistema. O front manda `X-Idle: 1` depois de 1 minuto sem toque nem tecla, e esse pedido não adia o fim da sessão. O tempo real também não. Sem isso, uma aba esquecida ficaria aberta para sempre.
- **Aparelho:** o cookie `dc_device`, de 1 ano, diz se o navegador já entrou na conta. O banco guarda só o hash.
- **Renovação:** o token de renovação troca a cada uso. Duas abas juntas: uma troca, e a outra recebe `REFRESH_ROTATED` (409) e só repete o pedido.
- **CSRF:** as gravações exigem a origem do front e, com login, o cabeçalho `X-CSRF-Token`. O valor vem no corpo do login e do `GET /auth/session`, e não em cookie.
- **Clínica ativa:** fica na sessão. Duas abas do mesmo navegador dividem a mesma clínica.

### Rotas

| Rota | O que faz |
|---|---|
| `POST /auth/login` e `/auth/login/code` | entra; com 2FA, a primeira devolve um vale de 5 minutos |
| `POST /auth/refresh` e `/auth/logout` | renova e sai |
| `GET /auth/session` e `POST /auth/clinic` | quem está logado, as clínicas e as permissões; escolhe ou troca de clínica |
| `GET` e `DELETE /auth/sessions`, `DELETE /auth/sessions/:id` | os aparelhos conectados |
| `POST /auth/password/forgot`, `/reset/preview`, `/reset` e `/change` | redefinir e trocar a senha. Na troca, `signOutOthers: false` deixa os outros aparelhos conectados |
| `POST /auth/password/not-me/preview` e `/not-me` | o link "não fui eu": mostra o acesso (`kind: 'device'`) ou a troca de e-mail (`kind: 'email'`); encerra tudo, bloqueia a senha e devolve o token para criar outra. Na troca pedida pela clínica ou pelo suporte (`kind: 'email-request'`), só cancela, e o token vem vazio |
| `PATCH /account/profile` | o nome e o celular, cada um por si: o que não vem fica como está, e o celular vazio é apagado. Devolve a sessão |
| `PATCH /account/preferences` | o tema, o menu recolhido e o jeito de ver a equipe, a lista de clínicas, os serviços e os pacientes (`teamView`, `clinicsView`, `servicesView` e `patientsView`), cada um por si |
| `PUT` e `DELETE /account/photo` | a foto da conta, em PNG ou JPEG, até 1 MB. Devolvem a sessão |
| `GET /people/:userId/photo` | a foto de alguém que quem pede enxerga. Para os outros, 404 |
| `GET` e `PATCH /clinic-settings/profile` | os dados da clínica. Grava só o que veio e devolve tudo |
| `GET /onboarding` | o passo a passo inicial: até onde foi, o que já foi preenchido, as sugestões e as vagas |
| `PUT /onboarding/type`, `/clinic`, `/hours`, `/attending` e `/services` | grava um passo |
| `POST /onboarding/invites`, `/skip-invites` e `/complete` | convida até 50 pessoas de uma vez, pula os convites e conclui |
| `GET /clinic-settings/slug-check` | se um nome no link é o de hoje, se está livre ou se é de outra clínica |
| `GET /clinic-settings/postal-code/:cep` | o endereço de um CEP: `FOUND`, `NOT_FOUND` ou `UNAVAILABLE` |
| `GET`, `PUT` e `DELETE /clinic-settings/logo` | o logo, em PNG ou JPEG, até 2 MB |
| `GET` e `PATCH /clinic-settings/hours` | os horários da semana, os feriados e os recessos, gravados juntos |
| `GET` e `PATCH /clinic-settings/parameters` | os minutos do aviso de paciente chegando, de 5 a 60 |
| `GET` e `POST /services` | as 5 categorias e o catálogo, com os inativos; cria um serviço, com ou sem o protocolo. Traz também quem tem agenda e quem realiza cada serviço |
| `GET` e `PATCH /services/:id` | um serviço, com as orientações e o protocolo. Grava só o que veio, também quem o realiza, e devolve tudo |
| `PUT /services/:id/protocol` | os passos do protocolo, a lista inteira na ordem. Vazia, apaga |
| `PUT /services/:id/versions/:professionalId` | os donos editam a versão própria de alguém. Só a que já existe |
| `GET /professionals` e `PATCH /professionals/:id` | quem tem agenda, com a grade e os serviços; grava só o que veio e devolve a lista |
| `PUT` e `DELETE /professionals/:id/photo` | a foto do perfil profissional, em PNG ou JPEG, até 1 MB |
| `GET /professionals/:id/photo` | a imagem, para qualquer pessoa da clínica |
| `GET` e `PATCH /my-professional`, `PUT` e `DELETE /my-professional/photo` | o próprio perfil, a grade e a foto de quem atende. Quem não atende recebe 403 |
| `PUT` e `DELETE /my-professional/protocols/:serviceId`, `POST .../check` | escrever, tirar e marcar como conferida a versão própria do protocolo |
| `PATCH /service-categories` | os nomes das categorias que mudaram. Devolve o catálogo |
| `GET` e `POST /patients` | uma página da lista, com os filtros, a ordem, os totais e as etiquetas; cria um cadastro, rápido ou completo |
| `GET` e `PATCH /patients/:id` | o cadastro inteiro. Grava só o que veio, e `null` esvazia |
| `POST /patients/:id/deactivate` e `/reactivate` | tira da lista de ativos e devolve. Repetir não é erro |
| `GET /patients/suggestions` | até 8 pacientes para a busca, com um limite de tentativas só dela |
| `POST /patients/check` | quem já usa um celular ou um CPF. Vai no corpo, para o CPF não ficar no endereço |
| `GET /patient-tags` | as etiquetas da clínica, para a página do paciente |
| `POST /patient-tags`, `PATCH` e `DELETE /patient-tags/:id` | cria uma etiqueta; muda o nome e apaga, só donos. Devolvem todas |
| `GET`, `POST` e `DELETE /account/email-change`, `POST .../resend` e `.../confirm` | a troca do e-mail de acesso |
| `POST /auth/email-confirm/preview` e `/auth/email-confirm` | o link da troca feita pelo suporte: para qual e-mail, e a confirmação, sem login |
| `GET /notifications` e `/notifications/bell` | a central, em páginas de 20, e o sino, com os 20 mais recentes |
| `POST /notifications/read`, `/read-all`, `/snooze`, `/cancel-snooze`, `/remove`, `/clear-read` e `/undo` | mudam os avisos. Cada resposta traz o `undo`, que o "Desfazer" manda de volta |
| `GET /notifications/stream` | o tempo real (SSE) |
| `GET /auth/two-factor`, `POST /setup`, `/enable`, `/disable` e `/recovery-codes` | o 2FA. Desligar e gerar códigos pedem a senha e um código |
| `GET /legal/documents/:slug` | o texto em vigor de um documento, sem login: `terms-of-use`, `privacy-policy` ou `data-processing-agreement` |
| `GET /legal/pending` e `POST /legal/acceptances` | o que falta aceitar, e o aceite de uma versão |
| `GET` e `POST /auth/signup` | o que o cadastro mostra (preços, versões dos documentos e se pede o captcha); começa um cadastro e devolve o comprovante (`ticket`) |
| `POST /auth/signup/status`, `/resend` e `/confirm` | pelo comprovante: como está o cadastro, outro código e a confirmação, que cria a clínica e entra |
| `POST /auth/signup/link/preview` e `/link` | pelo link do e-mail: de quem é o cadastro, e a confirmação com a senha dele |
| `GET /prices` | os preços para uma clínica nova, sem login: `baseMonthlyCents`, `seatMonthlyCents`, `semiannualDiscountPct` e `annualDiscountPct`. Sem tabela valendo, 503 |
| `GET /team` | a equipe da clínica aberta: pessoas, convites, vagas, preços e o que quem pede pode fazer |
| `POST /team/invites`, `POST .../:id/resend`, `PATCH` e `DELETE /team/invites/:id` | convida, reenvia, corrige e cancela |
| `POST` e `PATCH /team/members`, `POST .../:id/temp-password`, `/role`, `/deactivate`, `/reactivate` e `/two-factor/disable`, `DELETE .../:id/email-change` | cria com senha temporária, edita, define outra senha, muda o papel, desativa, reativa, desliga o 2FA e cancela a troca de e-mail |
| `POST /team/attendance` e `/team/seats` | o "Eu também atendo" e a quantidade de vagas |
| `POST /team/two-factor-requirement` | liga ou desliga a exigência do 2FA de um papel, com a senha |
| `GET /subscription` | o Meu plano: a situação, as datas, os preços, as vagas e quem as ocupa. Só para donos |
| `POST /subscription/seats` | muda a quantidade, com a que a pessoa viu na tela. Em somente leitura, só diminui, e `release` diz quem perde a agenda e qual convite cai |
| `POST /subscription/trial-notice` | dispensa o quadro do teste, ou o mostra de novo, para quem pede |
| `GET /ownership`, `POST /ownership/requests` e `.../:id/cancel`, `/accept` e `/decline` | a titularidade: quem é titular, o pedido aberto e a resposta. Todas devolvem a tela inteira |
| `POST /auth/invite/preview`, `/accept`, `/accept-with-account`, `/accept-with-code`, `/decline` e `/request-new` | pelo link do convite: de quem é, aceitar com conta nova, com a senha ou com o código do 2FA, recusar e pedir outro |
| `GET /platform/clinics` e `/platform/clinics/:id` | a lista, com o "Para agir agora", e uma clínica. O atendente recebe sem os valores |
| `POST /platform/clinics`, `POST .../:id/holder-invite/resend` e `PATCH .../:id/holder-invite` | cria a clínica com o convite de titular, reenvia e corrige |
| `POST /platform/clinics/:id/block`, `/unblock`, `/extend-trial` e `/seats` | as ações sobre a clínica |
| `GET /platform/support-access` | os acessos de suporte em andamento, em toda a plataforma |
| `GET /platform/clinics/:id/support-access` e `POST` na mesma rota | o histórico de uma clínica e a entrada |
| `GET /support-access/people`, `POST /support-access/unlock`, `/lock`, `/switch`, `/renew` e `/end` | os controles, dentro do acesso: quem dá para ver, liberar, voltar para só leitura, trocar, renovar e encerrar |
| `POST /platform/clinics/:id/members/:memberId/email` e `/two-factor/disable` | a troca do e-mail e o 2FA de alguém, pelo suporte |
| `GET` e `POST /platform/prices`, `POST .../:id/cancel` | as tabelas de preço, a próxima e o cancelamento |
| `GET /platform/documents`, `GET .../:kind/acceptances`, `POST .../:kind/versions`, `GET` e `PATCH .../versions/:id` | os documentos, quem aceitou, a versão nova, o texto e a edição da agendada |
| `POST /webhooks/resend` | os avisos de entrega, com a assinatura conferida |

### O que as telas recebem

- **Senha errada:** `attemptsLeft` e `captchaRequired`. Bloqueio: `unlockAt`, `retryInSeconds` e `supportCode`.
- **Senha temporária:** a sessão traz `tempPassword`, com o prazo e quem criou. Vencida, o erro do login traz `expiredAt`, `setById`, `setByName` e `clinicName`.
- **Pedir o link de senha:** `retryInSeconds` são 60 segundos ou, no último pedido, o que falta para a hora acabar.
- **Códigos de recuperação:** 10, no formato `XXXX-XXXX`, sem as letras e os números que se confundem. O banco guarda só o HMAC de cada um.

### Troca do e-mail (`modules/auth/account/`)

- **Só vale com o código:** 6 números, 15 minutos e 5 tentativas. Com 5 erros, o código morre e a pessoa pede outro; a sessão continua. Entre os envios, 60 segundos, e no máximo 3 por hora por pessoa. Cancelar e recomeçar não zera a contagem.
- **E-mail de outra conta:** a resposta é a mesma, e nenhum código sai. Quem recebe uma mensagem é a outra conta. O e-mail antigo de uma troca conta como em uso por 24 horas, enquanto o "não fui eu" vale.
- **Depois da troca:** os outros aparelhos saem, um link de senha pendente deixa de valer, e o e-mail antigo recebe o aviso.
- **"Não fui eu" da troca:** volta o e-mail antigo, além do que o de aparelho já faz. Numa sequência de trocas, desfazer uma derruba os links das seguintes, e o de uma anterior continua valendo.

### Documentos e aceites (`modules/legal/`)

- **Quem aceita o quê:** os Termos e a Política de privacidade, uma vez por pessoa, em qualquer clínica dela. O Contrato de tratamento de dados, uma vez por clínica, só por quem é titular. A equipe da plataforma não aceita nenhum.
- **Quando é pedido:** ao entrar ou ao abrir a página. O `GET /auth/session?opening=1` marca a abertura no `Session.openedAt`, e só contam as versões que já valiam nessa hora. Quem está com o sistema aberto não é interrompido.
- **Última pendência:** o `ACCEPT_LEGAL` vem depois da senha, do 2FA e da escolha da clínica. Até o aceite, as outras rotas respondem `LEGAL_ACCEPTANCE_REQUIRED` (403), e o banco nega os dados da clínica.
- **Só a versão em vigor é aceita.** Se ela mudou enquanto a pessoa lia, a resposta é `LEGAL_VERSION_OUTDATED` (409). Aceitar de novo o que já foi aceito não grava nada.
- **Histórico:** o `pending` traz, de cada documento, a versão que ela substitui e as que a pessoa já aceitou.

### Cadastro da clínica (`modules/auth/signup/`)

- **Nada nasce antes da confirmação:** o cadastro fica no `PendingSignup`. Ao confirmar, uma transação só cria a conta, a clínica, o vínculo de titular, a assinatura em teste e os três aceites, e apaga a linha.
- **Código e link:** o código de 6 números vale 15 minutos, com 5 tentativas. O link vale 24 horas e pede a senha do cadastro: sem ela, quem usasse o e-mail de outra pessoa ficaria com a conta quando ela clicasse.
- **E-mail que já tem conta:** as respostas são iguais em tudo (`emailTaken`), e o e-mail avisa que a conta existe.
- **Dois cadastros do mesmo e-mail:** cada um tem o seu código e o seu link. O primeiro confirmado vale, e os outros deixam de valer. Uma trava do banco pelo e-mail faz um esperar o outro.
- **Fim do teste:** 23:59 do 7º dia depois do cadastro, no fuso da clínica (`trialEnd()`).
- **Endereço da clínica (`slug`):** sai do nome, com número se repetir. Os endereços das telas do sistema são reservados (`clinic-slug.ts`): uma tela pública nova entra nessa lista.
- **Limpeza:** cada cadastro novo apaga os que passaram das 24 horas.
- **E-mail temporário:** recusado com `EMAIL_DISPOSABLE`, pela lista de `disposable-domains.data.ts`.
- **Limites:** 4 envios por hora por e-mail (o primeiro e 3 reenvios), somando todos os cadastros dele, com 60 segundos entre os reenvios; captcha a partir do 3º cadastro da mesma rede em 1 hora; por IP, por minuto, 10 cadastros, 10 senhas do link e 30 códigos.
- **Preços:** `PricesService.current()` traz a tabela que vale agora para uma clínica nova. O `published()` lê a mesma tabela e devolve só os números, para o `GET /prices`. A resposta sai com `no-store`: uma tabela nova aparece no site na hora.
- **Peças divididas com a troca de e-mail:** `email-code.ts` (o código), `send-limiter.ts` (os envios) e `email-in-use.ts` (o e-mail que já tem dono).

### Equipe, convites e vagas (`modules/team/`)

- **Quem pode:** os donos cuidam da recepção e dos profissionais; de outros donos e das vagas, só o titular (`assertCanManage()`). Os próprios dados se mudam no Meu perfil. O titular não muda de papel nem é desativado.
- **Vagas (`seats.ts`):** uma trava por clínica faz duas ações ao mesmo tempo esperarem uma pela outra. Sem vaga livre, a resposta é uma recusa; o titular manda junto a quantidade nova, com a que ele viu na tela. Se ela mudou no meio, a ação é recusada.
- **Convite:** o link vale 7 dias e só o hash fica no banco. Reenviar ou corrigir o e-mail troca o link. São 60 segundos entre os envios e 3 por hora por endereço.
- **Aceitar:** sempre com senha, mesmo com a pessoa conectada. O aceite dos documentos é gravado junto com o vínculo, numa transação só.
- **Desativar** tira o acesso no pedido seguinte da pessoa, porque o vínculo é lido em cada um. As outras clínicas dela não mudam.
- **Senha temporária:** definir outra encerra as sessões da pessoa e só vale enquanto ela não trocou a primeira.
- **E-mail trocado por um dono:** cria a mesma `EmailChangeRequest` do Meu perfil, e a pessoa confirma lá.
- **Dados da conta:** nome, celular e e-mail valem em todas as clínicas da pessoa. A auditoria das outras registra a mudança sem dizer quem fez.
- **Avisos e e-mails:** os textos estão em `team-texts.ts`.

### Titularidade (`modules/team/ownership*.ts`)

- **Quem pode:** todo dono vê a tela. Pedir é só de quem é titular, e cancelar, de quem pediu. Aceitar e recusar, de quem recebeu.
- **Um pedido por vez:** o banco garante. As mudanças passam pela mesma trava das vagas, então aceitar e cancelar ao mesmo tempo não se atropelam: o segundo recebe `CONFLICT` ("Este pedido não está mais aberto.").
- **Aceite:** o titular antigo sai e o novo entra na mesma transação. As permissões mudam no pedido seguinte de cada um.
- **Limites:** 60 segundos entre dois pedidos à mesma pessoa, e 3 por hora, na memória do processo.
- **Desativar ou mudar o papel** de quem ia receber cancela o pedido, com `automatic: true` na auditoria.

### 2FA exigido pela clínica (`two-factor-requirement.service.ts`)

- **Quando é pedido:** no login e ao abrir a página. O `Session.twoFactorDue` guarda isso, como o `openedAt` faz com os termos: quem está com o sistema aberto não é interrompido. Se a clínica deixa de exigir, a pendência some na hora.
- **Senha antes do QR code:** a sessão traz `setupNeedsPassword` quando a página foi reaberta. Vale também para a equipe da plataforma. Sem a senha, a resposta é `INVALID_PASSWORD` e não conta como erro.
- **Desligar o próprio 2FA** é recusado com `TWO_FACTOR_MANDATORY` enquanto alguma clínica da pessoa exigir.

### Configurações da clínica (`modules/clinic-settings/`)

- **Quem entra:** só donos (`clinic.settings`). Em somente leitura, a tela abre e nada se grava. O suporte vê, e grava com as alterações liberadas.
- **Uma mudança por vez:** cada gravação prende a linha da clínica, para o antes da auditoria ser o certo.
- **Clínica nova:** o `createInitialSettings()`, chamado pelo cadastro e pelo painel, cria os parâmetros no padrão, o horário de segunda a sexta, das 08:00 às 18:00, e as 5 categorias de serviços.
- **Documento:** o tipo e o número vêm juntos. Os dígitos são conferidos só quando ele muda, e o CNPJ aceita letras.
- **Nome no link** (`slug-rules.ts`):
  - são 3 trocas em 90 dias, contando a volta a um nome antigo. Na quarta, `SLUG_CHANGE_LIMIT`, com o `nextAt`;
  - o nome largado fica reservado por 90 dias para a própria clínica. O cadastro de uma clínica nova também o respeita;
  - uma trava no banco faz duas clínicas atrás do mesmo nome passarem uma por vez. O nome de outra, o reservado e o do sistema dão a mesma resposta, `SLUG_TAKEN`;
  - um nome de hoje maior que 40 letras continua valendo enquanto não muda.
- **CEP:** a API pergunta ao ViaCEP e manda só o número. Com o serviço fora do ar, ou depois de 4 segundos, a resposta é `UNAVAILABLE`, e a pessoa preenche à mão.
- **Horários:** até 2 períodos por dia, sem se cruzar. O "hoje" é o do fuso da clínica. Uma data que já passou dá `PAST_DATE`.
- **Horário que diminui corta as grades** (`cutSchedules()`), na mesma transação e de vez, também a de quem está sem agenda agora. Voltar ao horário antigo não devolve nada. `schedules` traz as grades de hoje, para a tela mostrar o corte antes de salvar.
- **Feriados nacionais:** todos começam fechados. Só há uma linha da clínica quando ela abre no feriado.
- **Feriado local e recesso:** o que já terminou sai da lista e fica no banco. O mesmo pedido mandado duas vezes não cria dois, e o que outra aba já tirou é ignorado. Dois recessos que se cruzam, ou dois feriados no mesmo dia (contando os nacionais), dão `DATE_TAKEN` (409). O recesso pode passar por um feriado.
- **Recesso em andamento:** tirar termina ele ontem, e os dias que já passaram ficam no banco.

### Passo a passo inicial (`modules/onboarding/`)

- **Quem entra:** só quem é titular (`clinic.seats`). O suporte lê, sem os valores para o atendente, e nunca grava. Em somente leitura, nada se grava.
- **Mesmas regras das telas:** cada passo grava pelo serviço da tela dele (`updateWithin()`, `createWithin()` e parecidos), numa transação só, com a auditoria de sempre.
- **Onde parou:** o `advance()` só leva o `onboardingStep` para a frente. A sessão o traz em `onboardingStep` da clínica, só para quem é titular, e `null` depois da conclusão. Concluído, toda gravação dá `CONFLICT`.
- **Resposta:** toda gravação devolve o passo a passo inteiro (`OnboardingView`).
- **Sugestões:** em `suggestions.ts`, por tipo de clínica. A tela recebe o nome, a duração e o preço; a categoria, o tipo e a cor saem do `detailsOf()` pela `key`.
- **Quem também atende:** ganha a grade igual ao horário da clínica. Enquanto as duas forem iguais, mudar o horário no passo 3 muda a grade junto.
- **Erros da lista:** voltam com o número da linha, como `services.2.name` e `people.0.email`. Com um erro, nada é gravado e nenhum convite sai (`createMany()`).

### Serviços (`modules/services/`)

- **Quem entra:** como nas configurações: só donos (`clinic.settings`), a somente leitura não grava, e o suporte grava com as alterações liberadas. São 60 pedidos por minuto por pessoa, somando as rotas.
- **Uma mudança por vez:** cada gravação prende a linha da clínica (`lockClinic()`), com a auditoria na mesma transação.
- **Não há exclusão.** Inativar tira o serviço do link, e reativar não o devolve. A API grava `showOnline` desligado num inativo, mesmo que venha ligado.
- **Nome único** na clínica, contando os inativos e sem contar acentos nem maiúsculas: `NAME_TAKEN` (409), com outro texto quando quem usa o nome está inativo. A comparação é a do banco (`name-keys.ts`), a mesma do índice único.
- **O que depende de mais de um campo** (`service-fields.ts`) é conferido no serviço como ele fica depois, também num pedido parcial:
  - a espera tem o começo e a duração, ou nenhum dos dois, e cabe no atendimento. A recusa vem em `waitDurationMinutes`, até quando foi a duração do atendimento que diminuiu;
  - a consulta tem o tipo da consulta, e o procedimento não. Ao virar procedimento, ele sai sozinho.
- **Protocolo** (`protocol.ts`): até 50 passos, cada um com um id que não muda com o texto nem com a ordem. Um id que não é desse protocolo vira um passo novo.
  - Só o procedimento grava. Quando ele vira consulta, os passos ficam guardados, e a resposta continua trazendo.
  - `updatedByName` vem vazio quando a mudança foi pelo suporte: a clínica não enxerga a conta de quem é da plataforma.
- **Categorias:** sempre 5, e só o nome muda. Duas podem trocar de nome entre si no mesmo pedido. Num nome repetido, `details.fields` tem o id de cada categoria recusada.
- **Textos:** saem o caractere nulo e o emoji cortado ao meio, que o banco recusa, e o acento fica junto da letra.
- **`usage`** (`service-usage.ts`): os agendamentos futuros e os pacotes vendidos. É zero enquanto não houver agenda nem pacotes.
- **Quem realiza** (`performers.ts`): o pedido traz só quem mudou, com o preço e a duração próprios (`null` é o padrão do serviço). Um serviço pode ficar sem ninguém.
  - Desmarcar guarda os valores e a versão do protocolo, e marcar de novo os devolve. `professionals` traz os valores guardados também de quem está desmarcado; `performers`, só quem realiza.
  - A espera do serviço cabe também na duração própria. A recusa vem em `professionals.<id>.durationMinutes`, até quando foi a espera que mudou.
  - Quem perdeu a agenda enquanto a tela estava aberta dá `CONFLICT`.
- **Protocolo que muda avisa** no sino quem realiza o serviço e tem versão própria, menos quem fez a mudança. Apagar o protocolo não avisa. Pelo suporte, o texto sai sem nome.

### Profissionais (`modules/professionals/`)

- **Quem tem agenda:** vínculo ativo de profissional, ou de dono com o "Eu também atendo". O `ProfessionalProfile.isActive` guarda isso, e só o `syncAgendaProfile()` o muda. Toda ação que mexe no vínculo o chama na mesma transação: o cadastro da clínica, o convite aceito, a conta criada, o papel, desativar e reativar, o "Eu também atendo", a titularidade e a vaga tirada no Meu plano.
- **Perfil novo:** o nome da conta, a primeira cor livre entre quem tem agenda (sem nenhuma, a menos usada), a grade vazia, sem serviços e fora do link. Quem perde a agenda guarda tudo e, ao voltar, encontra tudo como estava, também o link.
- **Quem muda:** os donos, tudo. A própria pessoa, o nome de exibição, a especialidade, o registro, a grade, a foto e a versão do protocolo; a cor, o link e os serviços, só os donos.
- **Grade** (`work-schedule.ts`): cada período cabe inteiro num período da clínica. São até 3 por dia num pedido, e a recusa vem em `week.<i>.periods`. O corte pelo horário da clínica pode deixar até 4 num dia.
- **`missingCouncil`:** sem registro e com um serviço ativo da categoria de injetáveis, a de `sortOrder` 3, mesmo com outro nome.
- **Duração guardada em que a espera nova não cabe:** o `savePerformers()` a apaga ao salvar a espera, também a de quem está sem agenda, e a mudança vai para a auditoria do serviço. O preço e a versão ficam. A conferência em `addServiceIds` continua como segurança.
- **Versão própria do protocolo** (`own-protocol.ts`): só de um procedimento que a pessoa realiza e que a clínica já escreveu.
  - `protocolSeenSteps` é o protocolo da clínica na última conferência. `isOutdated` compara os textos e a ordem com o de agora. Escrever ou editar também confere.
  - `PUT` e `POST .../check` levam o `seenAt`: a data do protocolo da clínica que a tela mostrava. Se ele mudou depois, conferir dá 409 `CONFLICT`; salvar grava o texto e deixa a versão por conferir.
  - Se a clínica apaga o protocolo, ou o serviço vira consulta, a versão fica guardada e escondida.
- **Foto:** é a do perfil, e não a da conta. Conta no espaço da clínica, e `photo` traz só a versão: o endereço usa o id do perfil.

### Pacientes (`modules/patients/`)

- **Quem entra** (`patients.edit`): dono e recepção gravam, e quem só atende consulta. Desativar e reativar pede o `patients.deactivate`; mudar o "Não quer receber promoções", também o `patients.promotions-opt-out`. Criar uma etiqueta é de quem grava; mudar o nome e apagar, só dos donos. São 120 pedidos por minuto por pessoa, e outros 120 só para as sugestões.
- **Lista** (`patient-queries.ts`): filtra, conta, ordena e pagina no banco, de 50 em 50. O SQL é escrito à mão, e o que a pessoa digita vai sempre como parâmetro. As linhas são lidas depois, pelo Prisma, só para os ids da página.
  - O vazio fica no fim nas duas direções, e o empate se resolve pelo nome e pelo id. Uma página além da última devolve a última.
  - A coluna `missing` ordena pela quantidade e depois pelos rótulos; a `origin`, pelo rótulo em português; a `age`, do mais novo para o mais velho.
  - Medido com 20 mil pacientes: de 10 a 90 ms por consulta, e cerca de 0,4 s na ordem por etiquetas.
- **Busca:** só números e pontuação, com 3 ou mais, procuram no CPF, no celular e no celular do responsável. O resto procura em qualquer parte do nome, sem acento. É com `strpos`, e não com `LIKE`: o `%` e o `_` são texto comum. As sugestões precisam de 2 letras ou de 3 números.
- **Menor de idade** (`patient-dates.ts`): é calculado pela data de nascimento e pelo dia de hoje no fuso da clínica, sem tarefa agendada. Quem faz 18 anos deixa de mostrar o responsável, que continua guardado.
- **Responsável** (`guardians.ts`): um por vez. Outro CPF é outra pessoa: a linha antiga é encerrada, e nasce uma nova.
  - O menor novo precisa de um, também no cadastro rápido. O que já existia e ganha só a data de nascimento pode seguir sem, com `GUARDIAN` em `missing`. Tirar o de quem continua menor é recusado.
  - Se o responsável é paciente, valem o nome, o CPF e o celular do cadastro dele, e as mudanças de lá acompanham. O que fica vazio lá não apaga o do menor.
  - No maior de idade, o `guardian` do pedido é ignorado. Mudar a data para a de um maior encerra o responsável.
- **Celular:** obrigatório, menos no menor com responsável. `phone` é o próprio, e `contactPhone`, o que se usa.
- **CPF:** único na clínica, contando os inativos (`CONFLICT` no campo `cpf`). O celular repetido é aceito, e o `/patients/check` avisa antes.
- **O que depende de mais de um campo** (`patient-fields.ts`): quem indicou existe só na origem "Indicação", e é um paciente ou um nome; "Nenhuma conhecida" não convive com outra alergia. O que veio no pedido vale mais do que o guardado. `ONLINE_BOOKING` não é escolhido por ninguém.
- **Promoções:** voltar a receber exige o `confirmedPromotions`. Ao marcar, a edição pode dizer como foi o pedido (`promotionsVia`: `IN_PERSON`, `WHATSAPP` ou `PHONE`), que volta em `promotions.via` e vai para a auditoria em `details.via`.
- **Observações:** cada mudança do texto guarda quem fez e quando, em `notesEdited`. Quem só consulta recebe `null`, e o texto do cadastro inicial não conta como edição.
- **Indicações:** o cadastro inteiro traz em `referrals` todos os que a pessoa indicou, também os inativos, do mais novo ao mais antigo.
- **`duplicates`:** o mesmo celular próprio, ou o mesmo nome e a mesma data de nascimento, só entre ativos. O menor e o responsável ligado a ele não contam. O resumo conta os pares, e só vai para quem pode juntar cadastros.
- **Suporte:** `health` vem `null`, e um pedido com alergias ou contraindicações é recusado (`SUPPORT_CLOSED`), mesmo com as alterações liberadas.

### Arquivos enviados (`modules/storage/`)

- **Onde ficam:** em `UPLOADS_DIR`, como `clinics/<clínica>/<arquivo>` e `users/<conta>/<versão>`. Nada do que a pessoa mandou entra no caminho. A pasta precisa entrar no backup junto com o banco.
- **Trocar** (`FileStorage.replace()`): grava o arquivo novo com outro nome, depois o banco, e só então apaga o antigo. Se o banco recusa, o novo sai do disco.
- **Cota** (`quota.ts`): 2 GB, mais 1 GB por vaga a mais. Cheia, o envio dá `STORAGE_FULL`. A foto da conta não conta na cota de ninguém.
- **Foto da conta:** fica na `User`, e não na `StoredFile`, porque o RLS da `User` já diz quem enxerga a pessoa. Nas listas de pessoas, `photo` traz o id da conta e a versão.

### Situação da assinatura (`modules/subscription/`)

- **`situationOf()`** diz a situação: `TRIAL`, `ACTIVE`, `PAST_DUE`, `READ_ONLY`, `CANCELED` ou `BLOCKED`. O bloqueio vale mais que o resto. O fim do teste e o da tolerância valem na hora exata, a cada pedido, sem esperar a tarefa agendada gravar.
- **Somente leitura e cancelada:** o `AccessGuard` recusa com `CLINIC_READ_ONLY` (403) toda gravação que pede uma permissão da clínica, menos a que tem `@WorksInReadOnly()`. As rotas da conta (`@LoggedIn`) não dependem da clínica. O aceite do convite, que acontece antes do login, confere por conta própria.
- **Bloqueada:** vira a pendência `CLINIC_BLOCKED`, e a sessão traz `blocked`, com a data e o nome de quem é titular. O motivo nunca sai na resposta.
- **Vagas:** usam a mesma trava da equipe. Se a equipe mudou no meio, a resposta é `CONFLICT`, com o texto pronto para a tela.

### Painel da plataforma (`modules/platform/`)

- **Quem entra:** só a equipe (`@PlatformOnly`). As ações, os preços e os documentos são do super admin. O atendente lê as clínicas, e os valores nem saem na resposta. Limite: 120 pedidos por minuto por pessoa.
- **Toda ação** devolve a clínica (ou a tela) atualizada, grava a auditoria da clínica e a da plataforma na mesma transação e só depois avisa. O motivo vai só para a da plataforma.
- **Senha:** bloquear, corrigir o convite, trocar e-mail, desligar o 2FA e cancelar a tabela. Errada, `INVALID_PASSWORD` (400).
- **Clínica sem titular:** o convite tem `becomesHolder`, e o teste começa no aceite. O link só sai na resposta de quem criou ou reenviou.
- **Mudança de preço** (`modules/prices/price-changes.service.ts`): ao salvar a tabela, cada clínica com valor diferente ganha uma `PriceChange` e o aviso. A tarefa `price-change` avisa quem faltou e troca a tabela no dia de cada uma. O ciclo já pago espera a renovação.
- **Documentos:** a data é à 0h de Brasília. A versão que já começou não se edita.
- **Avisos à clínica:** `OwnerNotifier` (`modules/subscription/`): o sino de todos os donos e o e-mail do titular.

### Acesso de suporte (`modules/support-access/`)

- **A sessão continua a de quem é do suporte.** O `Session.supportAccessId` aponta o acesso, e o `AccessGuard` monta quem pede como a pessoa vista: a clínica, o papel e as permissões dela. O `platformRole` fica vazio, senão a regra CP abriria as outras clínicas, e o `app.support_access` esconde as tabelas CC.
- **Prazos** (`support-access-rules.ts`): 15 minutos por acesso, 5 com as alterações liberadas e 5 para renovar depois do fim.
- **Gravação:** sem liberar, `SUPPORT_READ_ONLY`. As de `@ClosedInSupport()` e as da conta (`@LoggedIn`), `SUPPORT_CLOSED`. Com a clínica bloqueada, em somente leitura ou cancelada, `CLINIC_READ_ONLY`.
- **Fim do tempo:** `SUPPORT_TIME_UP` até renovar ou encerrar; depois, `SUPPORT_ENDED`.
- **Um acesso por pessoa da equipe:** `SUPPORT_ALREADY_OPEN` (409) sai antes de gastar a senha ou o código. Com `endOther`, encerra o outro.
- **Fim sem clique:** o `sweep()` do `SupportAccessStore` fecha os vencidos, os da pessoa desativada e os de sessão encerrada. Roda a cada minuto e logo depois de desativar alguém.
- **CSRF:** o token vale para a sessão, o acesso e a pessoa vista. Trocar de usuário dá um novo.
- **Auditoria:** `actorKind SUPPORT`, com o acesso e a pessoa vista. Entrar, liberar, trocar, renovar e encerrar vão para a da clínica e a da plataforma.
- **Atendente:** não recebe os preços do Meu plano, e os valores em R$ dos avisos do sino saem como "R$ •••".

### Tarefas agendadas (`modules/tasks/`)

| Tarefa | Quando | O que faz |
|---|---|---|
| `support-access` | todo minuto | encerra os acessos de suporte que acabaram e manda o aviso de fim. Não vai para o `CronExecution` |
| `subscription-situation` | toda hora | grava a somente leitura de quem passou do prazo e manda os avisos, a partir das 8h da clínica |
| `price-change` | toda hora | avisa as clínicas da mudança de preço e aplica a tabela nova no dia de cada uma |
| `expired-signups` | toda hora | apaga os cadastros que ninguém confirmou em 24 horas |
| `old-logs` | às 3h de São Paulo | apaga o `RateLimitHit`, o `CspViolation` e o `CronExecution` com mais de 90 dias |

- **Sem biblioteca de agendamento:** o `TaskRunner` confere, a cada minuto e na subida, o último horário de cada tarefa. O que passou com a API desligada roda quando ela volta.
- **Uma vez só:** o horário é gravado no `CronExecution` antes de rodar, e a chave única (`name` e `scheduledFor`) deixa só uma instância da API ficar com ele.
- **Clínica por clínica:** o `forEachClinic()` roda cada uma no contexto dela, como `SYSTEM`. A falha de uma não impede as outras.
- **Aviso sem repetição:** o `SubscriptionNotice` guarda o que já saiu. Se o envio falha, a marca sai e a hora seguinte tenta de novo.
- **Clínica bloqueada:** a situação continua sendo gravada, mas nenhum aviso sai.
- **Tarefa nova:** uma classe com `name`, `schedule` e `run(now)`, posta na lista do `tasks.module.ts`. Rodar duas vezes não pode repetir o efeito.
- **Só o `main.ts` liga as tarefas:** nos testes, nada roda sozinho.

### Limites do login

- **Bloqueio:** 5 senhas erradas da mesma conta no mesmo IP, por 30 minutos. A resposta e o log trazem um código `BLQ-XXXX-XX`.
- **Captcha:** a partir da 3ª falha do IP; um login certo zera. Com a Cloudflare fora do ar, o login segue; uma resposta de recusa dela, não.
- **Aviso à pessoa:** e-mail na 20ª falha da conta em 1 hora, somando todos os IPs.
- **2FA:** 5 tentativas por vale e 10 códigos errados por conta em 15 minutos. Cada código vale uma vez.
- **Confirmar com a senha** (ou com a senha e o código, no 2FA): 5 erros em 15 minutos encerram a sessão. A contagem é da sessão: quem entra de novo começa do zero.
- **Por IP, por minuto:** login 30, renovação 120, pedir o link de senha 10.
- Tudo fica na memória do processo. Reiniciar a API zera os contadores e os vales.

### E-mails (`modules/email/`)

- Sem `RESEND_API_KEY`, o e-mail sai no terminal da API, com os links.
- Cada envio fica no `EmailLog`, sem o conteúdo. Uma falha de envio não derruba o pedido.
- Devolução definitiva e bloqueio manual param os envios ao endereço. Marcar como spam é registrado, mas não para os e-mails de acesso.

### Auditoria (`modules/audit/`)

- **Gravar:** `AuditService.record(tx, lugares, registro)`, sempre com o `tx` da transação da ação. Sem o registro, a ação não vale.
- **Conta:** o `recordAccount()` grava em todas as clínicas ativas da pessoa e, se ela for da equipe, na plataforma.
- **Contexto:** o serviço troca o `app.clinic_id` dentro da transação, porque o RLS só aceita o registro na clínica do contexto, e o devolve no fim.
- **Ação nova:** uma chave no `AUDIT_ACTIONS`, com a categoria. A chave gravada não muda de nome.

| Ação | Quando | Onde |
|---|---|---|
| `access.signed_in` | entrou com uma clínica só, abriu uma clínica ou entrou no painel da plataforma. Traz como entrou e quantas vezes errou antes | só naquela clínica, ou na plataforma |
| `access.password_locked` e `access.code_locked` | 5 senhas erradas, ou 10 códigos errados | em todas da pessoa |
| `access.sessions_ended` | a pessoa encerrou outros aparelhos | em todas |
| `access.not_recognized` | o "não fui eu": todas as sessões encerradas e a senha bloqueada | em todas |
| `access.confirmation_failed` e `access.token_reused` | o sistema encerrou por 5 confirmações erradas ou por um token copiado | em todas |
| `account.*` | senha trocada ou redefinida; 2FA ligado ou desligado; códigos de recuperação renovados ou usados; nome ou celular mudado (`details.fields`, sem os valores); foto trocada ou tirada (`photo_updated` e `photo_removed`); e-mail trocado (`email_changed`) ou devolvido pelo "não fui eu" (`email_restored`) | em todas |

- **`legal.accepted`:** o aceite de um documento, com o tipo e a versão nos detalhes. Vai só para a clínica aberta.
- **`team.*`:** convites, contas criadas, dados, papel, desativação, "Eu também atendo", 2FA desligado e a exigência do 2FA de um papel, só na clínica aberta.
- **`ownership.*`:** o pedido, o cancelamento, a recusa e o aceite da titularidade. O `clinic.seats_changed` traz as vagas de antes e de depois.
- **`clinic.created`:** a clínica criada pelo cadastro, com as vagas e o fim do teste. Vai para a clínica e para a plataforma.
- **`clinic.*` das configurações:** `profile_changed`, `logo_changed`, `logo_removed`, `hours_changed` e `parameters_changed`, só na clínica, com o antes e o depois na coluna `changes`. O CPF sai pela metade. Salvar sem mudar nada não registra.
- **`service.*`:** `created`, `changed`, `deactivated`, `reactivated`, `protocol_changed` (os textos dos passos) e `categories_renamed`, só na clínica, com o antes e o depois. O nome do serviço vai em `details.name`, e a categoria, pelo nome. Um pedido que inativa ou reativa e muda outra coisa dá dois registros.
- **`professional.*`:** `changed` (o perfil e os serviços, pelos nomes), `schedule_changed`, `photo_changed`, `photo_removed` e `protocol_written`, `protocol_changed` e `protocol_removed` (os textos dos passos), só na clínica. O nome de exibição vai em `details.name`, e o serviço, em `details.service`. O preço e a duração próprios vão no `service.changed`, e as grades cortadas, no `clinic.hours_changed`, em `schedules`. Marcar como conferida não registra.
- **`patient.*`:** `created`, `changed`, `deactivated`, `reactivated`, `promotions_opted_out` e `promotions_opted_in`, só na clínica e sempre com o `patientId`. A origem, as etiquetas, as promoções e a situação vão no `changes`. Os dados pessoais, a saúde, as observações, quem indicou e o responsável, só no `personalChanges`, inteiros. Quando o cadastro do responsável muda o do menor, o registro do menor tem `details.because: 'guardian_changed'`.
- **`patient_tag.*`:** `created`, `renamed` e `deleted`, com o nome em `details.name` e, ao apagar, quantos pacientes a tinham.
- **`clinic.*` do painel:** bloqueio, desbloqueio, teste estendido, começo do teste, convite de titular e preço mudado. **`prices.*`** e **`legal.version_*`** ficam só na plataforma, e a edição da versão agendada guarda o antes e o depois.
- **Não são registrados:** o "Sair", o pedido do link de senha e menos de 5 senhas erradas sem entrada.
- **O bloqueio é gravado depois da resposta:** a demora diria a quem tenta que a conta existe. Uma falha nele vai para o log, e o bloqueio continua valendo.

### Avisos do sino (`modules/notifications/`)

- **Criar um aviso:** `NotificationsService.send()`, com quem recebe, a clínica, o tipo, o texto pronto e a tela que ele abre. O texto não leva conteúdo da ficha.
- **Segurança:** o `SecurityNotifier` manda o e-mail e põe o mesmo aviso no sino, em todas as clínicas da pessoa ou na plataforma. A gravação é em segundo plano e não derruba o pedido.
- **Tempo real:** o banco avisa pelo canal `notification_changed`, uma conexão só o escuta (`notification-listener.ts`), e o `stream` diz `changed` à pessoa certa. Não vai conteúdo: o front busca de novo.
  - O `status {live: false}` diz que a escuta caiu. O front passa a consultar a cada 1 minuto.
  - A conexão fecha em 10 minutos, e o front abre outra: assim o acesso é conferido de novo.
- **Datas:** o período e o adiamento chegam no relógio da clínica (`2026-12-23T09:00`), e o `zonedToUtc()` converte. O período aceita qualquer ano, porque o campo de data manda o ano pela metade durante a digitação.
- **Adiar:** de 5 minutos a 90 dias.

### Chaves

`JWT_SECRET` assina as sessões: trocá-la encerra todas, a não ser que a antiga fique em `JWT_SECRET_PREVIOUS`. `TWO_FACTOR_ENCRYPTION_KEY` cifra o 2FA: sem ela, quem tem o 2FA ligado não entra. As duas são obrigatórias.

## 11. Comandos

Todos rodam dentro de `backend/`.

| Comando | O que faz |
|---|---|
| `npm run start:dev` | sobe a API em modo de observação, na porta 3002 |
| `npm run start:test` | prepara o banco `daskclinic_test`, põe os dados de exemplo e sobe a API de teste, na porta 3012 (seção 12) |
| `npm run build` | gera o cliente do Prisma e compila para `dist/` |
| `npm run start:prod` | roda o que está em `dist/` |
| `npm run typecheck` | checa os tipos (`tsc --noEmit`) |
| `npm run lint` | ESLint em `src/` (`lint:fix` corrige o que der) |
| `npm run format` | Prettier em `src/` |
| `npm test` | testes unitários (`test:watch` também existe) |
| `npm run test:cov` | os unitários com a cobertura. Falha abaixo do piso (seção 12) |
| `npm run test:int` | prepara o banco `daskclinic_test` e roda os testes de integração, em série |
| `npm run test:int:db` | só prepara o banco `daskclinic_test` |
| `npm run setup` | prepara a máquina: cria o `.env`, se faltar, o papel da API e as tabelas (doc do banco, seção 2) |
| `npm run seed` | grava os dados de exemplo no banco da `DIRECT_URL` (abaixo) |
| `npm run secrets` | sorteia as chaves do login que faltam no `.env` e mostra as linhas para colar. Não muda o arquivo |
| `npm run db:role` | cria ou atualiza o papel `daskclinic_app` com a senha da `DATABASE_URL` |
| `npx prisma migrate deploy` | aplica as migrations no banco da `DIRECT_URL` |
| `npx prisma migrate status` | diz se o banco está em dia com as migrations |
| `npm run audit` | `npm audit` só das dependências de produção, a partir de "high" |

O `npm ci` roda o `prisma generate` no fim (`postinstall`). Para subir em outra porta: `PORT=3010`, por exemplo.

### Dados de exemplo (`npm run seed`)

O código está em `src/seed/`. A lista `SEED_PARTS` tem as clínicas, as contas, descritas no guia de instalação, as assinaturas, com a tabela de preços, os documentos com os aceites, os avisos do sino e a equipe da Clínica Modelo, com dois convites, e uma clínica criada pelo painel, à espera do titular. Cada funcionalidade nova acrescenta a sua parte.

As configurações das clínicas de exemplo também voltam ao original: os dados, o logo, os horários, os feriados nacionais e as trocas do nome no link. Os feriados locais e os recessos cadastrados por quem testa ficam.

O Instituto Aurora e o Espaço Vitta Estética voltam ao passo 1 do passo a passo inicial. Neles, os serviços e os perfis de quem atende são apagados, e os convites pendentes, cancelados, menos o da titular. As outras clínicas contam como prontas.

A Clínica Modelo tem 17 serviços, e as outras clínicas de exemplo, só as categorias. Os serviços e os nomes das categorias também voltam ao original, e os serviços cadastrados por quem testa ficam como estão. Se um deles usa o nome de um exemplo, é o exemplo que muda, para "Retorno (exemplo)", até o nome ficar livre.

Na Clínica Modelo, três pessoas atendem, como nas telas, e a Carla e a Beatriz têm uma versão própria de um protocolo que a clínica mudou depois. Nas outras clínicas, os perfis são como nascem. Rodar de novo restaura os perfis das contas de exemplo; os de quem a pessoa cadastrou ficam, com a grade cortada pelo horário restaurado.

A Clínica Modelo tem 16 pacientes, os das telas e uma inativa, e a segunda clínica tem 2, um deles com o mesmo CPF de alguém da Modelo. As idades e os aniversários do mês saem do dia em que o seed roda. Todas as clínicas de exemplo ganham as 5 etiquetas. Os pacientes e as etiquetas de quem testa ficam; se um deles usa o CPF de um exemplo, o exemplo fica sem CPF.

- **Travas:** só grava num banco da própria máquina (também olha o `?host=` da URL), recusa `NODE_ENV=production` e recusa um banco com migration faltando.
- **Tudo ou nada:** as partes rodam em ordem, numa transação só. Se uma falha, nada fica gravado, e a mensagem diz qual foi. Dois seeds ao mesmo tempo esperam um pelo outro.
- **Rodar de novo** volta os exemplos ao original, com as datas contadas a partir de hoje, e não toca no que a pessoa cadastrou.
- **Parte nova:** um objeto com `name` e `run({ tx, now })`, que devolve quantas linhas gravou, posto na `SEED_PARTS` depois das partes que ela usa.
  - Cada linha é gravada com `upsert`, pelo `seedId('assunto:nome')`, que dá sempre o mesmo UUID. Os mesmos dados vão no `create` e no `update`, para a volta ao original ser completa.
  - Nada de `deleteMany` sem os ids dos exemplos.
  - As datas saem do `now`, nunca de uma data fixa. A exceção são as datas passadas que as telas mostram: as dos protocolos e das versões próprias e a do Peeling de diamante inativo.
  - O seed entra como o superusuário e passa por cima do RLS: o `clinicId` de cada linha vai à mão.

## 12. Testes

### Unitários (`npm test`)

- **Onde ficam:** arquivos `*.spec.ts` ao lado do código, dentro de `src/`. Não dependem de banco.
- **Hoje:** 1449 testes em 109 arquivos.
  - `modules/onboarding/onboarding.spec.ts`: quem faz, cada passo, os erros por linha, os convites, a conclusão e as sugestões.
  - `modules/clinic-settings/*.spec.ts`: cada regra das configurações pela API, com quem pode, a somente leitura e a auditoria.
  - `modules/services/services.spec.ts`: cada regra do catálogo pela API: quem pode, cada limite dos dois lados, a espera no pedido parcial, o nome repetido, o protocolo e a auditoria.
  - `modules/professionals/professionals.spec.ts`: quem pode, os limites, a grade e o corte, os valores guardados, a versão própria, o aviso, a foto, as cores e a reativação.
  - `modules/patients/patients.spec.ts`: quem pode, cada mensagem, o responsável, a indicação, as promoções, as etiquetas e a auditoria. O `patient-dates.spec.ts` confere as idades, também em 29/02.
  - `common/images/image.spec.ts` e `modules/storage/storage.spec.ts`: o tipo e os metadados das imagens, e a troca de um arquivo que falha no meio. As imagens de teste vêm do `src/test/images.ts`.
  - `modules/team/*.spec.ts`: cada ação da equipe e do convite pela API, com quem pode, as vagas, os limites, os avisos e a auditoria. A titularidade e a exigência do 2FA estão no `ownership.spec.ts`.
  - `modules/auth/*.spec.ts` e `modules/auth/two-factor/*.spec.ts`: o login inteiro pela API, com um banco falso em memória (`src/test/auth/`).
  - `modules/auth/account/*.spec.ts`: os dados pessoais, o tema e a troca de e-mail, com o que muda em outra aba no meio do pedido.
  - `modules/auth/signup/*.spec.ts`: o cadastro inteiro pela API, os limites, o e-mail que já tem conta e as regras do endereço e do fim do teste. O `signup.int-spec.ts` confere no banco duas confirmações ao mesmo tempo.
  - `modules/auth/access.guard.spec.ts`: quem entra em cada tipo de rota, e a conferência de que toda rota diz quem entra.
  - `modules/permissions/permissions.spec.ts`: a matriz, comparada com a especificação.
  - `modules/email/email.spec.ts`: o conteúdo, o envio, os bloqueios e a assinatura dos avisos.
  - `config/port.spec.ts`: a porta padrão, os valores válidos e os recusados.
  - `config/env-file.spec.ts`: a leitura do `.env`, o ambiente que vale mais, o arquivo ausente.
  - `config/env.validation.spec.ts`: cada variável recusada, a lista com todos os problemas e as mensagens sem URL.
  - `config/timezone.spec.ts`: os fusos aceitos e recusados, e o UTC aplicado num processo à parte.
  - `config/app-version.spec.ts`: a ordem das fontes da versão e o teto.
  - `config/cors-origins.spec.ts` e `config/trust-proxy.spec.ts`: os valores aceitos, os recusados e a exigência em produção.
  - `common/security/security-headers.spec.ts`: os cabeçalhos em toda resposta, o HTTPS só em produção, o front liberado, o preflight e as origens de fora.
  - `modules/rate-limit/*.spec.ts`: a janela, o endereço que conta, o limite geral e o da rota numa API de verdade (429, saúde, preflight, proxy, e-mail, pessoa logada) e a gravação das recusas.
  - `modules/csp-report/csp-report.spec.ts`: a leitura de cada aviso, os ignorados, o 204, o corpo grande e o limite da rota.
  - `app.factory.spec.ts`: o prefixo `/api`, o 404 no formato comum, a saúde e o ping ligados e a conferência do banco na subida (com o `checkAppRole` trocado por um falso).
  - `common/errors/error-codes.spec.ts` e `describe-exception.spec.ts`: o status de cada código, as mensagens padrão, cada erro do Nest, do Prisma e do Fastify, e os campos do P2002.
  - `common/errors/api-exception.filter.spec.ts`: o formato comum numa API de verdade, com rotas que falham. Cobre a recusa de negócio, a falha inesperada (log e registro sem dados pessoais, com a pessoa e a clínica do contexto), o Prisma, o 404, o UUID, o JSON quebrado e vazio, o 415, o 413 (e a API seguindo no ar) e a URL inválida.
  - `common/logging/*.spec.ts`: o `X-Request-Id` (aceito, recusado, no 404), as opções do pino (formato, redação, query, rotas quietas, nível) e a limpeza dos dados pessoais.
  - `common/validation/validation-messages.spec.ts`: a tradução das mensagens e o `ValidationPipe` global numa rota de verdade.
  - `modules/error-log/client-errors.spec.ts` e `common/logging/mask-path.spec.ts`: a rota dos erros do front (gravação, recusas, banco fora e limite) e os endereços sem ids nem tokens.
  - `modules/error-log/error-log.service.spec.ts`: a gravação como o sistema, numa instrução, sem dados pessoais, com os tetos e sem lançar.
  - `modules/health/*.spec.ts`: o banco no ar, fora e lento, o cache e a consulta única, a memória e as três rotas.
  - `prisma/prisma.service.spec.ts`: o pool, a `DATABASE_URL` ausente ou inválida, as recusas da subida (com o `$queryRaw` falso) e o cliente entregue pelo proxy.
  - `prisma/rls-client.spec.ts`: o proxy sobre um cliente falso. Cobre cada caminho, os GUCs de cada contexto, o tipo T, a recusa sem contexto e o `$extends`.
  - `prisma/rls-catalog.spec.ts`: os tipos, o catálogo e os delegates embrulhados.
  - `prisma/rls-policies.spec.ts`: o texto esperado das políticas de cada tipo, a coluna do dono e as aspas das colunas.
  - `prisma/rls-check.spec.ts`: a conferência sobre retratos falsos do banco, com cada problema que ela aponta e os casos certos de cada tipo.
  - `common/context/request-context.spec.ts`: os `runAs...()`, o contexto da requisição, o `setRequestIdentity()` e os ids recusados.
  - `common/context/request-context.plugin.spec.ts`: o contexto em requisições de verdade, com um guard que grava a clínica. Inclui corpo grande, 25 requisições ao mesmo tempo e uma pela rede.
  - `database/app-role.spec.ts`, `database/database-url.spec.ts` e `database/connection-error.spec.ts`: o papel e os comandos dele, as URLs e as mensagens de conexão. Conferem também que nenhuma mensagem repete a senha.
  - `database/apply-app-role.spec.ts` e `cli/run-setup.spec.ts`: a criação do papel e o preparo da máquina, com o banco falso.
  - `modules/audit/audit.spec.ts`: cada ação da conta e do login, com a clínica e os detalhes certos.
  - `modules/notifications/*.spec.ts`: a lista, as ações, o "Desfazer" e o tempo real.
  - `modules/auth/not-me.spec.ts` e `security-bell.spec.ts`: o aparelho novo, o "não fui eu" e os avisos de segurança no sino.
  - `common/utils/zoned-time.spec.ts`: as horas no fuso da clínica, com horário de verão.
  - `seed/parts/notifications.spec.ts`: os avisos de exemplo, com as datas em Brasília e nenhuma no futuro.
  - `seed/parts/accounts.spec.ts`: as contas de exemplo, um titular por clínica e a senha temporária.
  - `seed/seed.spec.ts`: o id fixo, as travas do destino, a ordem das partes, a falha de uma delas e a migration faltando.
  - `test/integration/test-database.spec.ts`: as travas do banco de teste.
  - `test/api/test-api.spec.ts`: o ambiente da API de teste (banco, porta e CORS) e a recusa de uma porta ocupada.
- **Cobertura** (`npm run test:cov`): o piso é de 93% das instruções, 90% dos desvios, 89% das funções e 93% das linhas, um pouco abaixo da cobertura de 21/12/2026 (95, 92, 91 e 95).
  - Contam só os arquivos da API: os testes, a pasta `test/` e o `main.ts` ficam de fora.
  - O `npm test` não confere o piso. Ele sobe junto com a cobertura, e não baixa para um código passar.
- **Fuso:** o `jest.global-setup.mjs` põe `TZ=UTC` antes dos testes, como a API. Mudar o `process.env.TZ` dentro de um teste não muda o fuso das datas, porque o Jest isola o `process.env` de cada arquivo. O teste do fuso roda num processo à parte.
- **Pacotes só em ESM:** no Node 22, o Jest não carrega ESM a partir de código CommonJS (só a partir do Node 24.9). Por isso o `jest.config.mjs` tem a lista `ESM_ONLY_PACKAGES`: os pacotes dela passam pelo ts-jest e viram CommonJS antes do teste.
  - Hoje a lista tem só o `path-to-regexp` 9, que o `@fastify/middie` usa por dentro do adaptador Fastify.
  - Um teste que falhe com "Must use import to load ES Module" pede o pacote nessa lista.
  - Ao subir para o Node 24.9 ou mais novo, a lista pode sair.
- **Espiões no `PrismaService`:** o serviço é o proxy, e os métodos da classe rodam no cliente original. O `jest.spyOn` fica no `PrismaService.prototype`, não na instância. Na instância, o espião some atrás do proxy.
- **`process.env` no Jest:** cada arquivo de teste tem uma cópia isolada. O `process.loadEnvFile` do Node grava no ambiente do processo, fora dessa cópia, por isso o projeto usa o `loadEnvFile()` próprio.

### Integração (`npm run test:int`)

- **Onde ficam:** arquivos `*.int-spec.ts` ao lado do código. Rodam no banco `daskclinic_test`, nunca no `daskclinic` (as travas estão na doc do banco).
- **Hoje:** 270 testes em 34 arquivos.
  - `modules/onboarding/onboarding.int-spec.ts`: o passo a passo inteiro, uma lista recusada que não deixa nada gravado e cada `CHECK`.
  - `modules/clinic-settings/clinic-settings.int-spec.ts`: o isolamento, duas clínicas atrás do mesmo nome, envios de logo ao mesmo tempo, quem vê a foto e o suporte.
  - `modules/services/services.int-spec.ts`: o isolamento, o mesmo nome pedido ao mesmo tempo, a troca de nomes entre categorias, o suporte e cada `CHECK` da tabela. O `seed/parts/services.int-spec.ts` roda o seed de novo, com os nomes trocados e ocupados.
  - `modules/professionals/professionals.int-spec.ts`: o isolamento, os perfis criados pela migration, o corte da grade, a reativação, o aviso, a foto e cada `CHECK`. O `seed/parts/professionals.int-spec.ts` roda o seed de novo.
  - `modules/patients/patients.int-spec.ts`: o isolamento, o CPF e o número em pedidos ao mesmo tempo, a busca, todas as ordens, os filtros, os duplicados, o suporte sem a saúde, o log sem dados pessoais e cada `CHECK`. O `seed/parts/patients.int-spec.ts` roda o seed de novo.
  - `modules/platform/platform.int-spec.ts`: o painel no banco: o que cada papel lê, as ações, os preços e os documentos.
  - `modules/team/team.int-spec.ts`: o isolamento, as regras das tabelas, duas pessoas disputando a última vaga e a titularidade aceita e cancelada ao mesmo tempo.
  - `modules/auth/auth.int-spec.ts`: o login no banco, com o papel da API: a sessão inteira, renovações e códigos do 2FA ao mesmo tempo, o link de senha, o isolamento das contas e as regras das tabelas.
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
  - `modules/error-log/error-log.int-spec.ts`: o registro de erros com o papel dos testes:
    - a soma numa linha, por hora e por pessoa, também sem clínica;
    - os grupos por método, rota e mensagem, com os ids normalizados;
    - a reabertura do erro resolvido, com a versão;
    - a falha ao gravar que não chega a quem chamou;
    - o RLS do tipo PO: o sistema lê, a clínica e a pessoa não veem nada, e a clínica não grava;
    - a sessão em UTC e as datas que voltam iguais, também o padrão `CURRENT_TIMESTAMP`;
    - o P2002 de verdade do Prisma 7, com os campos;
    - a saúde com o banco de teste e com um banco fora do ar;
    - a API inteira: o 500 de uma rota chega ao banco, agrupado e sem dados pessoais, e o 404 não.
  - `modules/rate-limit/rate-limit-hits.int-spec.ts`: as recusas gravadas no desligamento e somadas na mesma linha, e o aviso de CSP agrupado, que só a plataforma lê.
  - `modules/audit/audit.int-spec.ts`: a trava contra mudar e apagar, o isolamento e a anonimização.
  - `modules/notifications/notifications.int-spec.ts`: a busca, o período, as ações, os fixos, o isolamento, o aparelho novo e o tempo real pela rede.
  - `seed/parts/notifications.int-spec.ts`: os avisos gravados de verdade, e a volta ao original.
  - `seed/parts/accounts.int-spec.ts`: as contas gravadas de verdade, e a volta ao original.
  - `seed/run-seed.int-spec.ts`: rodar de novo restaura os exemplos e deixa o resto, a falha desfaz tudo, e três seeds ao mesmo tempo não se atropelam.
  - `test/integration/test-prisma.int-spec.ts`: os clientes do Prisma dos testes no `daskclinic_test`, em UTC, e o papel dos testes.
  - `test/api/test-api.int-spec.ts`: a API como ela roda de verdade, num processo à parte, com pedidos pela rede:
    - a saúde, os erros, o erro do front, os cabeçalhos, o CORS e a gravação no banco de teste;
    - o limite de tentativas, as recusas gravadas no desligamento e a porta solta;
    - a subida recusada por um ambiente errado, pelo superusuário e pelo banco fora do ar, sem mostrar a senha.
- A configuração está no `jest.int.config.mjs`: a mesma dos unitários, com o `setup-env.ts` e até 60 s por teste.

### API de teste (`npm run start:test`)

A API de verdade, num processo à parte, para testar pelo navegador sem tocar no banco de desenvolvimento. O código está em `src/test/api/`.

- **Banco:** sempre o `daskclinic_test`, com o papel `daskclinic_test_app` e as travas da doc do banco. O comando prepara o banco e roda o seed antes, com a porta já conferida. Os testes de integração não usam o seed: cada um monta os próprios dados.
- **Arquivos:** os testes e a API de teste gravam em `node_modules/.cache/test-uploads/`, e nunca na pasta de desenvolvimento.
- **Porta:** 3012, ou a da `TEST_API_PORT`. A `PORT` do `.env` não vale aqui. Com a porta ocupada, ela não sobe.
- **CORS:** aceita só `http://localhost:5183`, ou o endereço da `TEST_CORS_ORIGIN`. O front de teste sobe com `VITE_API_URL=http://localhost:3012` e `npm run dev -- --port 5183`.
- **Compilação:** vai para `node_modules/.cache/test-api/`, e não para a `dist/`. Uma mudança no código pede para subir de novo.
- **Desligamento:** o Ctrl+C desliga a API normalmente. Se o processo que a subiu morrer, ela também desliga e solta a porta. No Windows, um sinal de outro processo mataria a API sem o desligamento do Nest. Por isso o pedido vai por mensagem e vira um SIGTERM dentro dela.
- **Junto com o `npm run test:int`:** não. Os testes sobem a API na mesma porta e apagam dados do mesmo banco. Encerre a API de teste antes.

## 13. Convenções

- TypeScript estrito (`strict: true`). A exceção é `strictPropertyInitialization: false`, como no padrão do NestJS, porque os DTOs são preenchidos pelo `class-transformer`.
- Nomes em inglês; comentários e mensagens em português.
- **Toda consulta ao banco roda num contexto:** numa requisição ou dentro de um `runAs...()` (seção 5).
- **Modelo novo:** entra no `RLS_CATALOG`, e a migration chama o `enable_rls()` com o tipo. A chave estrangeira para outra tabela da clínica leva o `clinicId` junto. O teste `rls-catalog.int-spec.ts` aponta o que faltar.
- `_nome` marca o que fica sem uso de propósito, e o ESLint aceita.
- Nos testes (`*.spec.ts` e `*.int-spec.ts`), parte das regras do typescript-eslint fica desligada (`no-explicit-any`, `unbound-method`, `no-unsafe-argument`, `no-unsafe-return` e `require-await`), porque os mocks esbarram nelas sem risco real. As de atribuição, chamada e acesso "unsafe" seguem como aviso, e o lint fica sem avisos: o corpo da resposta é lido com tipo (`res.json<ErrorResponseBody>()`).
- **Recusa de negócio:** `throw new DomainException({ code, message, details })`, com a mensagem em português para a tela. As outras exceções saem com a mensagem padrão do status.
- **Datas:** em UTC na API e no banco. O fuso da clínica só entra na tela e nos relatórios.
- **Segredos:** nenhuma mensagem, log ou erro repete uma URL do banco ou uma senha. Os scripts mostram só o host, a porta e o nome do banco.
- Fim de linha LF em todo o repositório (`.gitattributes` na raiz).

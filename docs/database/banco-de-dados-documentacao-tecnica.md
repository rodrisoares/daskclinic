# DaskClinic · documentação técnica do banco de dados

> Atualizada em 21/12/2026. Cobre o PostgreSQL da DaskClinic: as conexões, os papéis, as extensões, as funções de apoio, as migrations e o banco de teste. O mapa das tabelas, das ligações e dos tipos de RLS continua no [`modelo-geral.md`](modelo-geral.md). Esta doc cresce com cada migration.

## 1. Visão geral

- **Banco:** PostgreSQL 16.
- **Acesso:** Prisma 7.10, com o gerador `prisma-client-js` e o adaptador `@prisma/adapter-pg`, que usa o `pg` 8.
- **Arquivos:** o esquema fica em `backend/src/prisma/schema.prisma`, as migrations em `backend/src/prisma/migrations/` e a configuração do CLI em `backend/prisma.config.ts`.
- **Hoje:** o banco ainda não tem tabelas, só as extensões e as funções de apoio. As tabelas entram com as funcionalidades, cada uma com a política de RLS do seu tipo (C, CC, CP, U, P, PO ou T, no modelo geral) na mesma migration.
- **Convenções:** as do modelo geral. IDs em UUID guardados como texto (`String @id @default(uuid())`), datas em UTC, dinheiro em centavos (`...Cents`), percentuais em centésimos de ponto (`...Bps`), e nada se apaga.

## 2. Conexões

As URLs ficam no `backend/.env`, que está fora do git. O modelo é o `backend/.env.example`.

| Variável | Papel | Quem usa |
|---|---|---|
| `DATABASE_URL` | `daskclinic_app` | a API |
| `DIRECT_URL` | `postgres` (superusuário) | as migrations (pelo `prisma.config.ts`), o `npm run db:role` e os testes de integração |
| `TEST_DATABASE_URL` (opcional) | `postgres` | os testes de integração. Sem ela, vale a `DIRECT_URL` com o banco trocado por `daskclinic_test` |

- **O `.env` não passa por cima do ambiente.** Uma variável já definida no terminal vale mais que a do arquivo. A API, o Prisma e os scripts carregam o `.env` pelo `loadEnvFile()` (`src/config/env-file.ts`).
- **Senha com `@ : / # ? %`:** o caractere vira o código dele na URL (`@` = `%40`, `%` = `%25`).
- **Pool da API:**
  - até 10 conexões (`DATABASE_POOL_MAX`), com 2 mantidas abertas;
  - uma conexão parada fecha em 60 s;
  - a espera por uma conexão livre é de 10 s, e a espera para abrir uma transação, de 5 s;
  - cada comando SQL pode levar até 30 s (`DATABASE_STATEMENT_TIMEOUT_MS`). As migrations usam a `DIRECT_URL` e ficam fora desse limite.

## 3. Papéis

Um papel do PostgreSQL vale para o servidor inteiro, não só para um banco. O DaskFinances usa o papel `dask_app` no mesmo Postgres local, por isso o da DaskClinic tem um nome próprio.

### `daskclinic_app`: o papel da API

- **Atributos:** `LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION`. O Postgres não aplica o RLS a superusuário nem a papel com BYPASSRLS, mesmo com `FORCE ROW LEVEL SECURITY`.
- **Permissões no banco `daskclinic`:**
  - entra no banco (`CONNECT`) e usa o esquema `public`;
  - lê e grava todas as tabelas (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) e usa as sequências;
  - o mesmo vale para as tabelas que as próximas migrations criarem (`ALTER DEFAULT PRIVILEGES` do dono, o `postgres`);
  - não cria tabelas, não esvazia tabelas (`TRUNCATE`) e não cria tabelas temporárias.
- **Quem mais entra no `daskclinic`:** só o dono, os superusuários e o `daskclinic_app`. O acesso padrão de PUBLIC (`CONNECT` e `TEMPORARY`) é retirado, então o `dask_app` do DaskFinances não entra.
- **Criação:** pelo `npm run db:role` (`src/cli/db-role.ts`).
  - Lê o `backend/.env`. Entra pela `DIRECT_URL`, que precisa ser de um superusuário e do mesmo host, porta e banco da `DATABASE_URL`.
  - Cria o papel, ou atualiza o que já existe, com a senha da `DATABASE_URL` e os atributos fixos. Tudo numa transação.
  - Pode rodar de novo. Depois de trocar a senha no `.env`, basta rodar outra vez.
  - Nenhuma mensagem mostra a URL ou a senha.
- **Conferência na subida da API:** o `PrismaService` lê `rolsuper` e `rolbypassrls` do papel conectado. Se um dos dois for verdadeiro, a API não sobe, em nenhum ambiente.
- **Tabelas só de inclusão (como a auditoria):** o modelo pede que o papel tenha só `INSERT` e `SELECT` nelas. Quando a primeira entrar, o `db:role` precisa deixar de dar `UPDATE` e `DELETE` nela, senão uma nova rodada devolve essas permissões. O gatilho `reject_update_delete()` recusa as duas operações de qualquer jeito.

### `daskclinic_test_app`: o papel dos testes

- `NOLOGIN NOSUPERUSER NOBYPASSRLS`, com as mesmas permissões do `daskclinic_app`, só no banco `daskclinic_test`.
- Os testes entram como o `postgres` e trocam para ele com `-c role=daskclinic_test_app`. Assim valem as mesmas regras da API.

## 4. Extensões

| Extensão | Para quê |
|---|---|
| `unaccent` | busca que ignora acentos |
| `pg_trgm` | busca por parte do texto, com índice GIN de trigramas |

As duas vêm com o PostgreSQL (o instalador do Windows e a imagem oficial do Docker) e ficam no esquema `public`.

## 5. Funções de apoio

| Função | Retorna | O que faz |
|---|---|---|
| `app_user_id()` | `text` | o usuário logado (GUC `app.user_id`) |
| `app_clinic_id()` | `text` | a clínica ativa (GUC `app.clinic_id`) |
| `app_platform_role()` | `text` | o papel na plataforma (GUC `app.platform_role`). Só `SUPER_ADMIN`, `ATTENDANT` e `SYSTEM` contam |
| `app_support_access()` | `boolean` | o acesso de suporte (GUC `app.support_access`). Só o texto `'true'` liga |
| `immutable_unaccent(text)` | `text` | o `unaccent` com o dicionário fixo, aceito em índice |
| `normalize_for_search(text)` | `text` | o texto da busca: sem acento, em minúsculas e com os espaços normalizados |
| `reject_update_delete()` | `trigger` | recusa `UPDATE` e `DELETE` nas tabelas só de inclusão |

- **GUCs do RLS:** as políticas leem os GUCs por estas funções.
  - Valor ausente ou vazio vira `NULL`, e uma comparação com `NULL` não libera nenhuma linha: sem contexto, o banco nega.
  - Um papel de plataforma desconhecido também vira `NULL`.
  - A API grava os GUCs com `set_config(..., true)`, que vale só até o fim da transação. Quem grava é o proxy do Prisma (`backend/src/prisma/rls-client.ts`), no começo de cada transação, a partir do contexto da requisição ou de um `runAs...()`. Sem contexto, a consulta é recusada antes de chegar ao banco. Os detalhes estão na seção 5 da doc do backend.
  - Cada contexto grava assim:

    | Contexto | `app.user_id` | `app.clinic_id` | `app.platform_role` | `app.support_access` |
    |---|---|---|---|---|
    | requisição, antes do login | vazio | vazio | vazio | `false` |
    | requisição de quem está logado | o usuário | a clínica ativa | vazio, `SUPER_ADMIN` ou `ATTENDANT` | `true` só no acesso de suporte |
    | `runAsSystem()` | vazio | vazio | `SYSTEM` | `false` |
    | `runAsClinic()` | vazio | a clínica | vazio | `false` |
    | `runAsUser()` | o usuário | vazio | vazio | `false` |

  - As quatro funções são `STABLE`.
- **Busca:** `normalize_for_search('  JOSÉ  da Conceição ')` devolve `'jose da conceicao'`. As duas funções de busca são `IMMUTABLE`, então servem num índice:

  ```sql
  CREATE INDEX "Patient_name_search_idx" ON "Patient"
    USING gin (normalize_for_search("name") gin_trgm_ops);

  SELECT * FROM "Patient"
   WHERE normalize_for_search("name") LIKE '%' || normalize_for_search($1) || '%';
  ```

- **Tabelas só de inclusão:**

  ```sql
  CREATE TRIGGER "Tabela_insert_only" BEFORE UPDATE OR DELETE ON "Tabela"
    FOR EACH ROW EXECUTE FUNCTION reject_update_delete();
  ```

  - A recusa vale para qualquer papel, inclusive o superusuário. O erro tem o código `42501` e a mensagem `A tabela "Tabela" só aceita inclusão: UPDATE recusado.`
  - O `TRUNCATE` dos testes não passa pelo gatilho.

## 6. Migrations

| Migration | O que faz |
|---|---|
| `20261221120000_init` | as extensões `unaccent` e `pg_trgm` e as 7 funções de apoio. Nenhuma tabela |

- **Aplicar,** dentro de `backend/`, com backup antes:
  - `npx prisma migrate deploy`;
  - `npx prisma migrate status`, até dizer que o esquema está em dia.
- **Banco de teste:** recebe as migrations pelo `npm run test:int`, ou só pelo `npm run test:int:db`.
- **Regras:**
  - migration aplicada não se edita, porque o checksum quebra;
  - extensões, funções, gatilhos e políticas de RLS entram em SQL na migration, porque o Prisma não os representa no `schema.prisma`;
  - toda tabela nova entra com a sua política de RLS na mesma migration, e o modelo dela entra no `RLS_CATALOG` (`backend/src/prisma/rls-catalog.ts`) com o tipo. O typecheck do backend recusa um modelo fora do catálogo.
- **Versão do Prisma:**
  - o `prisma` e o `@prisma/client` ficam em `^7.10.1`. Desde 17/12/2026, o `latest` do npm aponta para o Prisma 8.0 RC, que é outro produto por dentro. Um `npm install prisma` sem versão traria ele;
  - o `overrides` do `package.json` força o `effect` `^3.22.6`. O `@prisma/config` 7.10.1 fixa o 3.20.0, que tem uma falha alta (ReDoS). Ele sai quando o Prisma atualizar o `effect`;
  - o `postinstall` roda o `prisma generate`, então o cliente é gerado a cada `npm ci`.

## 7. Banco de teste

- **Nome:** `daskclinic_test`, no mesmo servidor da `DIRECT_URL`. Os testes de integração nunca rodam no `daskclinic`.
- **Travas** (`src/test/integration/test-database.ts`):
  - o banco de destino precisa se chamar exatamente `daskclinic_test`;
  - e não pode ser o mesmo (host, porta e nome) da `DATABASE_URL` ou da `DIRECT_URL`.
- **Preparo** (`npm run test:int:db`, também no começo do `npm run test:int`). Pode rodar de novo:
  1. cria o banco, se faltar;
  2. aplica as migrations;
  3. garante o papel `daskclinic_test_app`;
  4. tira a entrada de PUBLIC no banco.
- **Ajudantes dos testes** (`src/test/integration/`):
  - `setup-env.ts` troca a `DATABASE_URL` e a `DIRECT_URL` pela URL do banco de teste antes de qualquer import;
  - `test-prisma.ts` tem o `createTestPrisma()` (superusuário) e o `createAppRolePrisma()` (papel dos testes);
  - `test-pg.ts` tem o `connectTestClient()`, o `inRollback()` (transação que sempre volta atrás) e o `sqlState()`.
- **Papéis provisórios:** os testes criam papéis só dentro de uma transação que volta atrás, ou criam e apagam no mesmo arquivo. Eles nunca rodam o `db:role`, que mudaria a senha do `daskclinic_app` de verdade.

## 8. Comandos

Todos rodam dentro de `backend/`.

| Comando | O que faz |
|---|---|
| `npm run db:role` | cria ou atualiza o papel `daskclinic_app` com a senha da `DATABASE_URL` |
| `npx prisma migrate deploy` | aplica as migrations pendentes no banco da `DIRECT_URL` |
| `npx prisma migrate status` | diz se o banco está em dia com as migrations |
| `npx prisma generate` | gera o cliente do Prisma (o `npm ci` já roda) |
| `npm run test:int` | prepara o `daskclinic_test` e roda os testes de integração, em série |
| `npm run test:int:db` | só prepara o `daskclinic_test` |

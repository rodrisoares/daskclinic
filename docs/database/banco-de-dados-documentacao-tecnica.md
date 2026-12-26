# DaskClinic · documentação técnica do banco de dados

> Atualizada em 23/12/2026. Cobre o PostgreSQL da DaskClinic: as conexões, os papéis, as extensões, as funções de apoio, as migrations e o banco de teste. O mapa das tabelas, das ligações e dos tipos de RLS continua no [`modelo-geral.md`](modelo-geral.md). Esta doc cresce com cada migration.

## 1. Visão geral

- **Banco:** PostgreSQL 16.
- **Acesso:** Prisma 7.10, com o gerador `prisma-client-js` e o adaptador `@prisma/adapter-pg`, que usa o `pg` 8.
- **Arquivos:** o esquema fica em `backend/src/prisma/schema.prisma`, as migrations em `backend/src/prisma/migrations/` e a configuração do CLI em `backend/prisma.config.ts`.
- **Hoje:** as extensões, as funções de apoio, as três tabelas do registro de erros da API e as duas da segurança HTTP (seção 7). As outras tabelas entram com as funcionalidades, cada uma com a política de RLS do seu tipo (C, CC, CP, U, P, PO ou T, no modelo geral) na mesma migration, pela função `enable_rls()` (seção 6).
- **Convenções:** as do modelo geral. IDs em UUID guardados como texto (`String @id @default(uuid())`), datas em UTC, dinheiro em centavos (`...Cents`), percentuais em centésimos de ponto (`...Bps`), e nada se apaga.

## 2. Conexões

As URLs ficam no `backend/.env`, que está fora do git. O modelo é o `backend/.env.example`.

| Variável | Papel | Quem usa |
|---|---|---|
| `DATABASE_URL` | `daskclinic_app` | a API |
| `DIRECT_URL` | `postgres` (superusuário) | as migrations (pelo `prisma.config.ts`), o `npm run db:role`, o `npm run seed` e os testes de integração |
| `TEST_DATABASE_URL` (opcional) | `postgres` | os testes de integração. Sem ela, vale a `DIRECT_URL` com o banco trocado por `daskclinic_test` |

- **Dois jeitos de ter o banco:** um PostgreSQL 16 instalado na máquina, com o `.env` preenchido à mão, ou o do `docker-compose.yml` da raiz.
- **O banco do Docker** (`docker compose up -d --wait`):
  - imagem `postgres:16`, a mesma versão do projeto. A alpine ordena os textos com acento de outro jeito;
  - só a própria máquina o alcança (`127.0.0.1`), porque a senha do `postgres` é fixa e está no repositório. Não serve para hospedagem;
  - porta 5432, ou a do `DB_PORT`, num `.env` na raiz. O Compose e o `setup` leem o mesmo arquivo;
  - os dados ficam no volume `daskclinic_db-data`. O `docker compose down -v` apaga tudo.
- **`npm run setup`** (`src/cli/run-setup.ts`), para o banco do Docker na primeira vez e depois de cada `git pull`:
  1. sem o `backend/.env`, monta um a partir do `.env.example`, com uma senha sorteada para o `daskclinic_app`. Se ele já existe, é usado como está e nunca muda;
  2. espera o banco responder, por até 60 s. Uma recusa, como a da senha, para na hora;
  3. grava o `.env` novo só depois de conectar, cria ou atualiza o papel (o mesmo código do `db:role`) e aplica as migrations.
- **O `.env` não passa por cima do ambiente.** Uma variável já definida no terminal vale mais que a do arquivo. A API, o Prisma e os scripts carregam o `.env` pelo `loadEnvFile()` (`src/config/env-file.ts`).
- **Senha com `@ : / # ? %`:** o caractere vira o código dele na URL (`@` = `%40`, `%` = `%25`).
- **Sessão em UTC:** a API abre toda conexão com `-c timezone=UTC` (o `withUtcSession()`, somado ao `options` que a URL já tiver). As colunas de data são `TIMESTAMP(3)`, sem fuso, e guardam a hora em UTC.
  - O motivo: o adaptador do pg manda as datas do Prisma como texto em UTC, sem o fuso, e lê as colunas de data como UTC. Mas o `DEFAULT CURRENT_TIMESTAMP` usa o fuso da sessão. O Postgres local da máquina está no fuso de Brasília, e sem a sessão em UTC o padrão gravaria a hora local, 3 horas fora.
  - O `psql` e o pgAdmin abrem a sessão no fuso do servidor: a hora que eles mostram nas colunas é a de UTC, sem conversão.
  - A API também roda com `TZ=UTC` (doc do backend, seção 4).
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
- **Criação:** pelo `npm run db:role` ou pelo `npm run setup`, com o mesmo `applyAppRole()` (`src/database/apply-app-role.ts`).
  - Lê o `backend/.env`. Entra pela `DIRECT_URL`, que precisa ser de um superusuário e do mesmo host, porta e banco da `DATABASE_URL`.
  - Cria o papel, ou atualiza o que já existe, com a senha da `DATABASE_URL` e os atributos fixos. Tudo numa transação.
  - Pode rodar de novo. Depois de trocar a senha no `.env`, basta rodar outra vez.
  - Nenhuma mensagem mostra a URL ou a senha.
- **Conferência na subida da API:** o `PrismaService` lê `rolsuper` e `rolbypassrls` do papel conectado. Se um dos dois for verdadeiro, a API não sobe, em nenhum ambiente.
- **Tabelas só de inclusão (como a auditoria):** o papel fica só com `SELECT` e `INSERT` nelas.
  - O `make_insert_only()` da migration tira o `UPDATE` e o `DELETE` (seção 6).
  - O `db:role` e o preparo do banco de teste dão as permissões em todas as tabelas e depois tiram de novo o `UPDATE` e o `DELETE` das que têm o gatilho `reject_update_delete()`. Assim, rodar de novo não devolve essas permissões.
  - O gatilho recusa as duas operações de qualquer jeito, para qualquer papel.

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
| `enable_rls(tabela, tipo, coluna)` | `void` | liga e força o RLS e cria as políticas do tipo. Só nas migrations (seção 6) |
| `make_insert_only(tabela)` | `void` | torna a tabela só de inclusão: o gatilho e as permissões. Só nas migrations (seção 6) |
| `anonymize_audit_log(paciente)` | `integer` | troca os dados pessoais de um paciente na auditoria da clínica do contexto, e devolve quantos registros mudou (seção 7) |
| `notification_derived()` | `trigger` | preenche a ordem no sino e o texto da busca de um aviso |
| `patient_derived()` | `trigger` | preenche o nome da busca e da ordem de um paciente (`searchName`) |
| `notification_changed()` | `trigger` | manda o id da pessoa no canal `notification_changed`, quando a transação termina |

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

- **Tabelas só de inclusão:** o gatilho é posto pelo `make_insert_only()` (seção 6), que cria o equivalente a:

  ```sql
  CREATE TRIGGER "Tabela_insert_only" BEFORE UPDATE OR DELETE ON "Tabela"
    FOR EACH ROW EXECUTE FUNCTION reject_update_delete();
  ```

  - A recusa vale para qualquer papel, inclusive o superusuário. O erro tem o código `42501` e a mensagem `A tabela "Tabela" só aceita inclusão: UPDATE recusado.`
  - O `TRUNCATE` dos testes não passa pelo gatilho.

## 6. RLS das tabelas

Cada tabela tem um tipo no modelo geral, e o tipo diz quem lê e quem grava. O isolamento fica no banco: uma rota que esqueça um filtro continua sem ver a outra clínica.

### Políticas de cada tipo

A migration da tabela chama a função `enable_rls()`, que liga o RLS, força o RLS também para o dono da tabela (`FORCE`) e cria as políticas do tipo:

| Tipo | Quem lê | Quem grava | Políticas |
|---|---|---|---|
| **C** | a clínica do contexto | a mesma | `rls_all` |
| **CC** | a regra C, fora do "ver como" (`app.support_access`) | a mesma | `rls_all` |
| **CP** | a regra C, ou qualquer papel da plataforma | a regra C, ou o `SUPER_ADMIN` e o `SYSTEM` | `rls_read` e `rls_write` |
| **U** | o usuário do contexto, ou qualquer papel da plataforma | só o usuário do contexto | `rls_read` e `rls_write` |
| **P** | todos, até antes do login | só o `SUPER_ADMIN` | `rls_read` e `rls_write` |
| **PO** | qualquer papel da plataforma (`SUPER_ADMIN`, `ATTENDANT` ou `SYSTEM`) | o mesmo | `rls_all` |
| **T** | sem RLS: a rota pública acha a linha pelo hash do token | | nenhuma |

- **Coluna do dono:** `"clinicId"` em C, CC e CP, e `"userId"` em U. Outra coluna vai no terceiro argumento, como o `id` na própria `Clinic`. P e PO não têm coluna do dono.
- **`clinicId` no PO:** é aceito. Só a plataforma lê, e a coluna só anota de qual clínica veio o caso (o registro de erros, os acessos de suporte). Nos tipos U e P, a conferência recusa a coluna, porque ela sugeriria um isolamento que a política não faz. A exceção é o que é da pessoa em cada clínica, como o `Notification`: ele entra no `PERSONAL_BY_CLINIC`, e o filtro da clínica é da API.
- **As políticas valem para todos os papéis** (`PUBLIC`) e são `PERMISSIVE`. O `rls_write` é `FOR ALL`, e o Postgres soma as políticas no `SELECT`: onde a leitura é mais larga, o `rls_read` abre só a leitura.
- **Exemplo da regra C,** como o Postgres a guarda:

  ```sql
  CREATE POLICY rls_all ON "Patient"
    USING ("clinicId" = app_clinic_id())
    WITH CHECK ("clinicId" = app_clinic_id());
  ```

- **O `WITH CHECK`** recusa a inclusão de uma linha de outra clínica e a troca do dono numa alteração, com o código `42501`.
- **Rodar de novo:** a função troca só as políticas `rls_all`, `rls_read` e `rls_write` pelas do tipo e não mexe em outras.
- **Recusas:** tipo desconhecido ou T (`22023`), coluna do dono que não existe (`42703`) e coluna do dono em P ou PO (`22023`).
- **Segurança:** as duas funções são `SECURITY INVOKER`, com o `search_path` fixo, e o `EXECUTE` delas foi tirado de PUBLIC. O papel da API não as roda, e só o dono da tabela muda o RLS.

### Na migration de uma tabela nova

```sql
CREATE TABLE "Patient" (...);
SELECT enable_rls('"Patient"', 'C');

CREATE TABLE "Clinic" (...);
SELECT enable_rls('"Clinic"', 'CP', 'id');

CREATE TABLE "AuditLog" (...);
SELECT enable_rls('"AuditLog"', 'C');
SELECT make_insert_only('"AuditLog"');
```

- O modelo entra no `RLS_CATALOG` (`backend/src/prisma/rls-catalog.ts`) com o mesmo tipo. A coluna do dono diferente vai no `RLS_KEY_COLUMNS`, e a tabela só de inclusão no `INSERT_ONLY_MODELS`.
- **Regra própria:** a tabela que precisa de outra regra (por exemplo, a `User`, que os colegas de clínica também leem) cria as políticas à mão, liga e força o RLS, e entra no `RLS_OWN_RULES` com as políticas esperadas.
- **Tipo T:** a tabela fica sem RLS. Ela não chama o `enable_rls()`.

### Chaves estrangeiras entre tabelas da clínica

O Postgres confere a chave estrangeira sem o RLS. Uma chave só com o id deixaria a clínica A apontar para um registro da B. O erro também seria diferente para um id que não existe, o que revelaria que o id existe em outra clínica (decidido em 21/12/2026).

- Entre tabelas da clínica (C, CC e CP), a chave leva a coluna do dono das duas:

  ```sql
  -- na tabela-mãe
  UNIQUE ("clinicId", "id")
  -- na filha
  FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient" ("clinicId", "id")
  ```

- No Prisma: `@@unique([clinicId, id])` na mãe e `@relation(fields: [clinicId, patientId], references: [clinicId, id])` na filha.
- A ligação com a própria `Clinic` é `"clinicId"` → `Clinic("id")`, que já é a coluna do dono dela.
- As chaves para tabelas de fora da clínica (como o `createdById` → `User`) seguem simples.
- Com a chave assim, a ligação com outra clínica dá o mesmo erro do id que não existe (`23503`).

### Tabelas só de inclusão

O `make_insert_only(tabela)` põe o gatilho `reject_update_delete()` e tira `UPDATE`, `DELETE` e `TRUNCATE` de todos os papéis que os têm, menos o dono. O papel da API fica com `SELECT` e `INSERT`. Ele roda depois do `CREATE TABLE`, porque o `ALTER DEFAULT PRIVILEGES` dá `UPDATE` e `DELETE` ao papel em toda tabela nova.

### O que passa por cima do RLS

- **Visão:** lê as tabelas com as permissões do dono dela, que passa por cima do RLS. Toda visão leva `WITH (security_invoker = true)`.
- **Visão materializada:** não tem RLS. Não se usa.
- **Função `SECURITY DEFINER`:** roda com os poderes do dono. Não se usa, a não ser com o motivo escrito no `ALLOWED_SECURITY_DEFINER` (`backend/src/prisma/rls-check.ts`). Hoje há uma, a `anonymize_audit_log()`. As das extensões não contam.
- **Partição:** lida direto, ela não tem as políticas da tabela-mãe. A conferência aponta a partição como tabela fora do catálogo.

### Conferência automática

O teste `backend/src/prisma/rls-catalog.int-spec.ts` lê o `daskclinic_test`, com todas as migrations, e compara com o catálogo (`findRlsProblems`, na doc do backend). Ele quebra quando:
- uma tabela não está no `RLS_CATALOG`, ou o catálogo cita uma tabela que não existe;
- falta ENABLE ou FORCE, a coluna do dono não existe, ou a política não é exatamente a do tipo;
- uma tabela com `clinicId` é do tipo U ou P, fora do `PERSONAL_BY_CLINIC`;
- uma tabela do tipo T tem RLS;
- uma tabela só de inclusão não tem o gatilho, ou o papel da API ainda grava nela;
- há uma visão sem `security_invoker`, uma visão materializada, uma função `SECURITY DEFINER` ou uma chave estrangeira entre tabelas da clínica sem o `clinicId`.

O teste `rls-policies.int-spec.ts` confere o comportamento de cada tipo com o papel dos testes, em 9 contextos, numa tabela provisória.

## 7. Tabelas

### Registro de erros da API (tipo PO)

As falhas inesperadas da API (5xx), gravadas pelo `ErrorLogService` como o sistema. Só a plataforma lê. A tela de leitura (RF-ADM-09) vem com o painel da plataforma.

| Tabela | O que guarda | Chave |
|---|---|---|
| `ErrorLog` | um erro agrupado: método, rota normalizada, status, mensagem sem dados pessoais e o hash dela, o stack, a contagem, o estado (`OPEN`, `IN_PROGRESS`, `RESOLVED`), o responsável, as datas (primeira, última, resolução, reabertura), as versões e o último ID de requisição | `id`; único em método + rota + status + hash |
| `ErrorLogHourly` | a contagem de cada erro por hora (UTC) | `errorLogId` + `hour` |
| `ErrorLogUser` | a contagem por pessoa atingida e clínica, com a última vez | `id`; único em `errorLogId` + `userId` + `clinicId` |

- **Clínica vazia:** o índice único do `ErrorLogUser` é `NULLS NOT DISTINCT` (Postgres 15 ou mais novo), para a mesma pessoa sem clínica somar numa linha só. O `ON CONFLICT` da gravação acha esse índice. O `schema.prisma` não tem como dizer isso; a migration diz, e o `prisma migrate diff` não aponta diferença.
- **Ligações:** as duas filhas apontam para o `ErrorLog` com `ON DELETE CASCADE`. O `userId`, o `clinicId` e o `assigneeId` não têm chave estrangeira: a pessoa e a clínica são só anotação, e as tabelas delas ainda não existem.
- **Índices:** `lastSeenAt` (decrescente), `status` e `assigneeId` no `ErrorLog`; `hour` no `ErrorLogHourly`; pessoa e clínica, cada uma com a última vez decrescente, no `ErrorLogUser`.
- **Tetos das colunas:** método 8, rota 300, mensagem 500, hash 64, versões 40 e ID da requisição 64 caracteres. A API corta antes de gravar.

### Contas, sessões e clínicas

| Tabela | Tipo | O que guarda |
|---|---|---|
| `User` | própria | a conta: nome, e-mail (único, em minúsculas), hash da senha, papel na plataforma, senha temporária, o link de redefinição (só o hash), o celular, o tema, o menu recolhido e o jeito de ver a equipe, a lista de clínicas, os serviços e os pacientes (`teamView`, `clinicsView`, `servicesView` e `patientsView`) e a foto (versão, tipo e tamanho) |
| `EmailChangeRequest` | U | uma troca do e-mail de acesso: o antigo, o novo, o hash do código ou do link, as tentativas, de onde foi confirmada e o link "não fui eu" |
| `UserTwoFactor` | U | o segredo do 2FA cifrado, o último código usado e os hashes dos códigos de recuperação |
| `Session` | U | um aparelho conectado: o hash do token de renovação, a validade, a clínica ativa e como terminou |
| `Clinic` | CP | a clínica, com os dados das configurações, o logo, o espaço usado, o tipo, quem a criou pelo painel e o bloqueio (quando, o tipo, por quê e quem). A coluna do dono é o próprio `id` |
| `ClinicMember` | CP | o vínculo de uma pessoa com uma clínica: papel, titular, "Eu também atendo" e se está ativo |
| `EmailLog` | PO | cada e-mail enviado, sem o conteúdo: para quem, modelo, situação e as datas de entrega |
| `EmailSuppression` | PO | os endereços que não recebem mais e-mail, com o motivo |

- **Regra própria da `User`:** lê a própria pessoa, a plataforma e os colegas da clínica ativa (`EXISTS` no `ClinicMember`). Grava só a própria pessoa. As políticas ficam à mão na migration e no `RLS_OWN_RULES`.
- **Campos que a API nunca devolve:** `passwordHash` e `passwordResetTokenHash` saem das consultas pelo `omit` global do Prisma (`OMITTED_FIELDS`). Quem precisa de um deles pede com `omit: { campo: false }` ou no `select`. Os outros segredos (`secretEncrypted`, `recoveryCodeHashes`, `tokenHash`, `codeHash` e `notMeTokenHash`) ficam nas tabelas do tipo U, que só os serviços da conta leem, e a resposta é montada campo a campo.
- **`EmailChangeRequest`:** uma aberta por pessoa (índice parcial `EmailChangeRequest_open_key`) e o e-mail novo em minúsculas (`CHECK`). A linha fica depois de confirmada, cancelada ou desfeita.
- **Troca pedida por um dono:** `requestedById` e `requestedClinicId`. Vazios, a própria pessoa pediu.
- **Código ou link** (`EmailChangeRequest_one_proof`): a troca feita pelo suporte tem o `confirmTokenHash`; as outras, o `codeHash`.
- **`sidebarCollapsed` vazio:** a pessoa ainda não escolheu, e vale a largura da janela.
- **Regras no banco:** e-mail em minúsculas; um titular por clínica (índice parcial `ClinicMember_holder_key`); o titular é um dono ativo; o "Eu também atendo" é só de dono; uma pessoa tem um vínculo por clínica.

### Configurações da clínica

| Tabela | Tipo | O que guarda |
|---|---|---|
| `ClinicSettings` | C | os parâmetros, uma linha por clínica. Hoje, só os minutos do aviso de paciente chegando |
| `BusinessHours` | C | um período de funcionamento: o dia da semana (1 é segunda, 7 é domingo), quando abre e quando fecha |
| `NationalHoliday` | P | os feriados nacionais, um por data. A migration traz os de 2026 a 2036, sem Carnaval nem Corpus Christi |
| `ClinicClosure` | C | um feriado local, um recesso, ou a decisão da clínica de abrir num feriado nacional |
| `ClinicSlugChange` | CP | cada troca do nome no link: de qual, para qual, quem trocou e até quando o antigo fica reservado |
| `StoredFile` | C | um arquivo enviado: o tipo, o caminho no disco, o formato, o tamanho e se conta na cota |

- **Horas em texto,** `HH:MM`, no relógio da clínica. Um `CHECK` confere o formato e se o fim vem depois do começo.
- **`ClinicClosure` por tipo** (`ClinicClosure_kind_fields`): o feriado local tem o `scope` (municipal ou estadual), o nacional aponta para o `NationalHoliday`, e o recesso não tem nenhum dos dois.
- **`ClinicSlugChange` é do tipo CP** porque o sistema precisa ver os nomes reservados pelas outras clínicas.
- **Logo:** a `Clinic` aponta para o `StoredFile` com o próprio `id` junto, então o arquivo de outra clínica não serve. A versão no endereço da imagem é o `id` do arquivo.
- **Instagram** (`Clinic_instagram`): só o nome de usuário, sem o `@` e em minúsculas.
- **Passo a passo inicial:** a `Clinic` guarda em `onboardingStep` o primeiro passo que falta, de 1 a 7 (`Clinic_onboarding_step`), e em `onboardingCompletedAt` quando ele terminou.
- **`storageUsedBytes`** muda na mesma transação do envio.
- **Documento inteiro ou nenhum** (`Clinic_document_whole`): o tipo e o número andam juntos. A foto da `User` segue a mesma regra (`User_photo_whole`).
- **Documento repetido** entre clínicas é aceito.

### Serviços

| Tabela | Tipo | O que guarda |
|---|---|---|
| `ServiceCategory` | C | uma categoria: o nome e a ordem, de 1 a 5. Toda clínica tem sempre as 5 |
| `Service` | C | um serviço do catálogo: o tipo, o tempo, o preço em centavos, a cor, o que aparece no link, o retorno, as sessões, as orientações, o protocolo e se está ativo |

- **Nome do serviço único na clínica** (`Service_name_unique`): um índice sobre o `normalize_for_search("name")`, que conta os inativos e não diferencia acentos nem maiúsculas.
- **Nome da categoria único** (`ServiceCategory_name_unique`): uma restrição `EXCLUDE` adiada, conferida no fim da transação, para duas trocarem de nome entre si. Um índice único recusaria no meio da troca. O erro é o `23P01`.
- **O Prisma não representa nenhum dos dois:** ficam só na migration, e o `prisma migrate diff` não aponta diferença.
- **Limites** (`Service_limits`): duração de 5 a 720 minutos, preparo até 240, preço até R$ 99.999,99, retorno de 1 a 730 dias e de 1 a 100 sessões.
- **O que anda junto:** o tipo da consulta só na consulta (`Service_kind_fields`); a espera inteira ou nenhuma, dentro da duração (`Service_wait`); o inativo com a data e fora do link (`Service_active`).
- **Protocolo** (`Service_protocol`): `protocolSteps` é uma lista JSON de 1 a 50 passos, `{ id, text }`, com a data da última mudança. Sem passos, a coluna é vazia. Ele fica guardado quando o procedimento vira consulta.
- **A categoria é da mesma clínica:** a chave leva o `clinicId`.

### Profissionais

| Tabela | Tipo | O que guarda |
|---|---|---|
| `ProfessionalProfile` | C | o perfil de quem tem ou já teve agenda, um por vínculo: o nome de exibição, a especialidade, o registro no conselho, a cor, a foto e se aparece no link |
| `WorkSchedule` | C | um período da grade: o dia da semana (1 é segunda), quando começa e quando termina |
| `ProfessionalService` | C | um serviço que a pessoa realiza, ou já realizou: o preço e a duração próprios e a versão própria do protocolo |

- **`ProfessionalProfile.isActive`:** tem agenda agora. Quem a perde guarda o perfil, a grade e os serviços.
- **`ProfessionalService.isActive`:** marcado agora. Desmarcar não apaga a linha, e marcar de novo devolve os valores. O preço ou a duração vazios são os do serviço.
- **Textos** (`ProfessionalProfile_texts`): o que não foi preenchido é vazio, e não um texto em branco.
- **A grade dentro do horário da clínica** é regra da API: o banco confere só o formato e se o fim vem depois do começo (`WorkSchedule_times`).
- **Versão própria** (`ProfessionalService_protocol`): os passos, a data e o `protocolSeenSteps` (o protocolo da clínica na última conferência) andam juntos. Cada lista tem de 1 a 50 passos.
- **Tudo da mesma clínica:** as chaves para o vínculo, a foto, o perfil e o serviço levam o `clinicId`.

### Pacientes

| Tabela | Tipo | O que guarda |
|---|---|---|
| `Patient` | C | o cadastro: o número na clínica, o nome, o contato, o CPF, o nascimento, a origem e quem indicou, as alergias e contraindicações, as observações, as promoções, se está ativo e como nasceu |
| `PatientGuardian` | C | um responsável de um menor, de agora ou do histórico (`endedAt`), com a ligação ao cadastro dele, se também for paciente |
| `PatientTag` | C | uma etiqueta livre da clínica. Toda clínica nasce com 5 |
| `PatientTagAssignment` | C | uma etiqueta num paciente |

- **`searchName`:** o nome pelo `normalize_for_search()`, gravado pelo gatilho `Patient_derived`. A coluna usa a ordem `"C"`, a mesma em toda máquina, e o índice `("clinicId", "isActive", "searchName", "id")` serve a lista.
- **`number`:** o seguinte ao maior da clínica, com a linha da clínica presa durante a gravação.
- **CPF único na clínica** (`Patient_cpf_unique`): um índice parcial, que conta os inativos. Outra clínica pode ter o mesmo.
- **Um responsável por vez** (`PatientGuardian_current_unique`): só um sem `endedAt`. Aos 18 anos nada muda na linha: a API calcula pela data.
- **Sem celular, só com a data de nascimento** (`Patient_phone`). Se é mesmo um menor com responsável, quem confere é a API: o banco não olha outra tabela.
- **O que anda junto:** quem indicou só na origem `REFERRAL`, um paciente ou um nome (`Patient_referral`); `NONE_KNOWN` sozinho (`Patient_health`); as promoções com a data (`Patient_promotions`); o inativo com a data (`Patient_active`).
- **`noPromotionsVia`:** como foi o pedido, só com `noPromotions` ligado (`Patient_promotions_request`). Vazio quando não foi informado.
- **`notesEditedAt` e `notesEditedById`:** a última edição das observações. O autor só existe com a data (`Patient_notes_editor`), e fica vazio quando foi o suporte.
- **`noPromotionsById` vazio:** foi a própria pessoa, pelo link, ou o suporte. O `createdById` segue a mesma regra.
- **Nome da etiqueta único** (`PatientTag_name_unique`), sem contar acentos nem maiúsculas.
- **Tudo da mesma clínica:** as chaves para o paciente, a etiqueta, quem indicou e o responsável levam o `clinicId`.

### Documentos e aceites

| Tabela | Tipo | O que guarda |
|---|---|---|
| `LegalDocumentVersion` | P | uma versão de um documento: o texto, o resumo e os itens do que mudou, se é provisória, desde quando vale e quem editou a agendada. Única por documento e número |
| `LegalAcceptance` | CP | o aceite: a versão, a pessoa, a clínica, a data, o IP e o navegador. Único pelos três primeiros |

- **Aceite não se perde:** as chaves são `ON DELETE RESTRICT`.
- **Na `Session`,** o `openedAt` é a última vez que a pessoa entrou ou abriu a página. Só as versões que já valiam nessa hora são exigidas.

### Cadastro e assinatura

| Tabela | Tipo | O que guarda |
|---|---|---|
| `PendingSignup` | T | um cadastro à espera da confirmação do e-mail: os dados, os hashes do código e do link, os prazos e as versões aceitas |
| `PriceTable` | P | uma versão da tabela de preços, em centavos por mês, com o número, os descontos dos ciclos, as datas das clínicas novas e das atuais, e o cancelamento |
| `PriceChange` | CP | a mudança de preço de uma clínica: a tabela nova, quando vale, e quando foi avisada, aplicada ou cancelada. Única por clínica e tabela |
| `Subscription` | CP | a assinatura da clínica, uma por clínica: a situação, a tabela de preços, o ciclo, as vagas e as datas do teste, do atraso, da somente leitura e do cancelamento |
| `SubscriptionNotice` | C | um aviso da assinatura já enviado: o tipo e o prazo a que ele se refere. A chave única evita o repetido |

- **`PendingSignup` se apaga:** ao confirmar, ou quando o link passa das 24 horas. Os prazos dos envios ficam na memória da API.
- **A primeira tabela de preços** vem na migration, para o cadastro funcionar num banco vazio.
- **Regras no banco:** e-mail em minúsculas, pelo menos 1 vaga, e uma assinatura em teste com o começo e o fim. Sem os dois, o teste espera o convite ser aceito.
- **Cada situação com a sua data** (`Subscription_situation_dates`): o atraso exige o começo dele; a somente leitura, e só ela, tem o `readOnlySince`; e a cancelada exige o fim e o dia em que os dados se apagam.
- **Bloqueio inteiro ou nenhum** (`Clinic_blocked`): a data, o tipo, o motivo e quem bloqueou andam juntos.
- **No `ClinicMember`,** `trialNoticeDismissedUntil` diz até quando a pessoa dispensou o quadro do teste.

### Equipe e vagas

| Tabela | Tipo | O que guarda |
|---|---|---|
| `ClinicInvite` | CP | um convite: o e-mail, o nome, o papel, se a pessoa vira titular (`becomesHolder`), o hash do link, a validade, os envios, quem convidou e como terminou |
| `OwnershipTransfer` | C | um pedido de titularidade: de quem, para quem, a situação e as datas. Um aberto por clínica (índice parcial `OwnershipTransfer_one_open_per_clinic`) |
| `TwoFactorRequirement` | CP | um papel que precisa do 2FA para entrar na clínica, quem ligou e quando |
| `SeatChange` | CP | cada mudança na quantidade de vagas: de quanto para quanto, quem mudou e, quando foi a plataforma, o motivo |

- **Vencido é calculado** pelo `expiresAt`: o `status` continua `PENDING`. Um convite recusado fica `CANCELED`, e a auditoria diz que foi recusa.
- **Regras no banco:** um convite aberto por e-mail em cada clínica (índice parcial `ClinicInvite_one_open_per_email`), e-mail em minúsculas, "Eu também atendo" só de dono, e a data certa para cada situação. O convite de titular é de dono, e há um por clínica (índice parcial `ClinicInvite_one_holder_per_clinic`).
- **O link é lido antes do login,** então a API procura o convite como o sistema.
- **Vaga ocupada não é gravada:** é a soma dos vínculos ativos com agenda e dos convites de quem terá agenda, abertos e não vencidos.

### Auditoria

| Tabela | Tipo | O que guarda |
|---|---|---|
| `AuditLog` | C | o que aconteceu na clínica: quem (`actorKind` e `actorUserId`), a ação e a categoria, sobre o quê, o antes e o depois (`changes`), os detalhes, o IP e o navegador |
| `PlatformAuditLog` | PO | o mesmo para a equipe da plataforma, com o motivo e a clínica atingida |

- **Só de inclusão:** as duas usam o `make_insert_only()`. Nem o superusuário altera ou apaga uma linha. O `TRUNCATE` do dono, que os testes usam, não passa pelo gatilho.
- **Dados pessoais do paciente** ficam só no `personalChanges`, que exige o `patientId`. O `changes` e o `details` não os recebem.
- **Anonimização:** a única mudança que o gatilho aceita é trocar o `personalChanges` por `"[anonimizado]"`, com todas as outras colunas iguais. O papel da API não tem `UPDATE`, então ela passa pela `anonymize_audit_log()`, que é `SECURITY DEFINER` e só alcança a clínica do contexto.
- **Quem fez:** `USER` e `SUPPORT` exigem o `actorUserId`. Um bloqueio é do `SYSTEM`, com a conta atingida em `entityType` e `entityId`.
- **Conta com registro não se apaga:** a chave para a `User` e a `Clinic` é `ON DELETE RESTRICT`.
- **Na `Session`,** `signInMethod`, `passwordFailures` e `codeFailures` guardam como a pessoa entrou, para o registro da clínica que ela abrir depois.

### Avisos do sino

| Tabela | Tipo | O que guarda |
|---|---|---|
| `Notification` | U | um aviso de uma pessoa: a clínica (vazia na plataforma), o tipo, o texto pronto, a tela que ele abre e a situação (lido, adiado, removido) |

- **Fixo:** o `CHECK` `Notification_fixed_stays` recusa adiar ou remover um aviso fixo.
- **Colunas do gatilho:** `bellAt` e `searchText` saem das outras colunas. A API não as grava.
- **Remover** só preenche o `removedAt`, para o "Desfazer". Nada é apagado por enquanto.
- **Tempo real:** cada mudança manda só o id da pessoa pelo `pg_notify`. O conteúdo é lido pela API, com o RLS.
- **Na `Session`,** `deviceIdHash` é o hash do cookie do navegador; `notMeTokenHash` e `notMeExpiresAt` são do link "não fui eu".
- **Na `User`,** `passwordLockedAt` marca a senha bloqueada pelo "não fui eu". Criar outra a limpa.

### Acesso de suporte

| Tabela | Tipo | O que guarda |
|---|---|---|
| `SupportAccess` | CP | cada acesso de alguém da equipe a uma clínica: o motivo, o começo, até quando vale, até quando as alterações estão liberadas, o fim e por quê |
| `SupportAccessView` | CP | cada pessoa vista no acesso, com o papel na hora, o começo, o fim e se as alterações foram liberadas |

- **Um por vez:** dois índices únicos parciais deixam um acesso aberto por pessoa da equipe e uma pessoa vista por acesso.
- **`Session.supportAccessId`:** aponta o acesso em andamento daquela sessão. A sessão continua a de quem é do suporte.
- **`AuditLog`:** um registro `SUPPORT` exige o `supportAccessId` e o `viewedAsUserId` (CHECK).
- **`Notification.body`:** até 1.000 letras, para caber o motivo inteiro.

### Tarefas agendadas

| Tabela | Tipo | O que guarda |
|---|---|---|
| `CronExecution` | PO | cada vez que uma tarefa rodou: o nome, o horário marcado, a situação, o começo, o fim, os números e o erro. Única por nome e horário |

### Segurança HTTP

| Tabela | Tipo | O que guarda | Chave |
|---|---|---|---|
| `RateLimitHit` | T | as recusas por excesso de tentativas (429): hora (UTC), regra, método, rota declarada, quem foi recusado (`ip:<endereço>` ou `user:<id>`), a contagem e a última vez | `hour` + `rule` + `method` + `route` + `subject` |
| `CspViolation` | PO | os bloqueios da CSP nas nossas páginas: página, diretiva, o que foi bloqueado, o modo (`enforce` ou `report`), o lugar no código, a contagem e as datas | `id`; único no `fingerprint` (SHA-256 da página, da diretiva, do bloqueio e do modo) |

- **`RateLimitHit` é do tipo T** porque as recusas acontecem antes do login. Ela não guarda e-mail nem o caminho pedido. O IP é dado pessoal: uma tarefa apaga as linhas com mais de 90 dias, e faz o mesmo no `CspViolation` e no `CronExecution`.
- **Índices:** quem foi recusado com a hora decrescente, no `RateLimitHit`; `lastSeenAt` decrescente, no `CspViolation`.

## 8. Migrations

| Migration | O que faz |
|---|---|
| `20261221120000_init` | as extensões `unaccent` e `pg_trgm` e as 7 funções de apoio. Nenhuma tabela |
| `20261221190000_rls_policies` | as funções `enable_rls()` e `make_insert_only()`, sem `EXECUTE` para PUBLIC. Nenhuma tabela |
| `20261221210000_error_log` | o tipo `ErrorLogStatus` e as tabelas `ErrorLog`, `ErrorLogHourly` e `ErrorLogUser`, do tipo PO, com o índice `NULLS NOT DISTINCT` (seção 7) |
| `20261221230000_rate_limit_and_csp` | as tabelas `RateLimitHit` (tipo T) e `CspViolation` (tipo PO) (seção 7) |
| `20261222180000_accounts_and_clinics` | as contas, sessões, clínicas, vínculos e e-mails (seção 7) |
| `20261222230000_audit_log` | a `AuditLog` (tipo C) e a `PlatformAuditLog` (tipo PO), só de inclusão, a `anonymize_audit_log()` e as colunas da entrada na `Session` (seção 7) |
| `20261223000000_notifications` | a `Notification` (tipo U), com os dois gatilhos, e as colunas do aparelho novo na `Session` e na `User` (seção 7) |
| `20261223120000_account_profile` | o tipo `Theme`, as colunas `theme` e `sidebarCollapsed` na `User` e a `EmailChangeRequest` (tipo U) (seção 7) |
| `20261224120000_legal_documents` | o tipo `LegalDocumentKind`, a `LegalDocumentVersion` (tipo P), a `LegalAcceptance` (tipo CP) e a coluna `openedAt` na `Session` (seção 7) |
| `20261225120000_signup_and_subscriptions` | a `PendingSignup` (tipo T), a `PriceTable` (tipo P), com a primeira tabela de preços, e a `Subscription` (tipo CP) (seção 7) |
| `20261226120000_team_invites_and_seats` | a `ClinicInvite` (tipo C), a `SeatChange` (tipo CP) e quem pediu a troca na `EmailChangeRequest` (seção 7) |
| `20261226130000_team_view_preference` | o tipo `ListView` e a coluna `teamView` na `User` |
| `20261227120000_ownership_and_required_two_factor` | a `OwnershipTransfer` (tipo C), a `TwoFactorRequirement` (tipo CP) e o `Session.twoFactorDue` (seção 7) |
| `20261228120000_subscription_situation` | o bloqueio na `Clinic`, as datas da situação na `Subscription`, a `SubscriptionNotice` (tipo C) e a `CronExecution` (tipo PO) (seção 7) |
| `20261229120000_platform_clinics` | o tipo, a origem e o tipo do bloqueio na `Clinic`, o convite de titular, o link da troca de e-mail, a próxima tabela de preços, a `PriceChange` (tipo CP) e a edição do documento agendado. A `ClinicInvite` passa do tipo C para o CP (seção 7) |
| `20261230120000_support_access` | o tipo `SupportEndReason`, a `SupportAccess` e a `SupportAccessView` (tipo CP), a coluna `supportAccessId` na `Session`, a regra do registro do suporte na `AuditLog` e o texto maior na `Notification` (seção 7) |
| `20261231120000_clinic_settings` | os dados da clínica e o espaço usado na `Clinic`, a foto na `User`, a `ClinicSettings`, a `BusinessHours`, a `ClinicClosure` e a `StoredFile` (tipo C), a `NationalHoliday` (tipo P), com os feriados até 2036, e a `ClinicSlugChange` (tipo CP). As clínicas que já existem ganham os parâmetros e o horário padrão (seção 7) |
| `20270101120000_services` | a `ServiceCategory` e a `Service` (tipo C) e a coluna `servicesView` na `User`. As clínicas que já existem ganham as 5 categorias (seção 7) |
| `20270102120000_professionals` | a `ProfessionalProfile`, a `WorkSchedule` e a `ProfessionalService` (tipo C) e o tipo de arquivo `PROFESSIONAL_PHOTO`. Quem já atende ganha o perfil, com a grade vazia e fora do link (seção 7) |
| `20270103120000_patients` | a `Patient`, a `PatientGuardian`, a `PatientTag` e a `PatientTagAssignment` (tipo C) e a coluna `patientsView` na `User`. As clínicas que já existem ganham as 5 etiquetas (seção 7) |
| `20270104120000_patient_page` | na `Patient`, como foi o pedido de não receber promoções e quem editou as observações e quando |
| `20270105120000_onboarding` | na `Clinic`, o Instagram e até onde foi o passo a passo inicial. As clínicas que já existem contam como prontas |

- **Aplicar,** dentro de `backend/`, com backup antes:
  - `npx prisma migrate deploy`;
  - `npx prisma migrate status`, até dizer que o esquema está em dia.
- **Banco de teste:** recebe as migrations pelo `npm run test:int`, ou só pelo `npm run test:int:db`.
- **Regras:**
  - migration aplicada não se edita, porque o checksum quebra;
  - extensões, funções, gatilhos e políticas de RLS entram em SQL na migration, porque o Prisma não os representa no `schema.prisma`;
  - toda tabela nova entra com a sua política de RLS na mesma migration, pelo `enable_rls()`, e o modelo dela entra no `RLS_CATALOG` (`backend/src/prisma/rls-catalog.ts`) com o tipo. O typecheck do backend recusa um modelo fora do catálogo, e o teste de integração recusa a tabela sem a política certa (seção 6).
- **Versão do Prisma:**
  - o `prisma` e o `@prisma/client` ficam em `^7.10.1`. Desde 17/12/2026, o `latest` do npm aponta para o Prisma 8.0 RC, que é outro produto por dentro. Um `npm install prisma` sem versão traria ele;
  - o `overrides` do `package.json` força o `effect` `^3.22.6`. O `@prisma/config` 7.10.1 fixa o 3.20.0, que tem uma falha alta (ReDoS). Ele sai quando o Prisma atualizar o `effect`;
  - o `overrides` também força o `mysql2` `^3.27.0`. O `prisma` 7.10.1 fixa o 3.24.4, que tem uma falha alta (SQL injection num modo do MySQL). O projeto não usa MySQL, mas o `npm run audit` falharia. Ele sai quando o Prisma atualizar o `mysql2`;
  - o `postinstall` roda o `prisma generate`, então o cliente é gerado a cada `npm ci`.

## 9. Banco de teste

- **Nome:** `daskclinic_test`, no mesmo servidor da `DIRECT_URL`. Os testes de integração nunca rodam no `daskclinic`. A API de teste (`npm run start:test`, na doc do backend) usa o mesmo banco.
- **Travas** (`src/test/integration/test-database.ts`):
  - o banco de destino precisa se chamar exatamente `daskclinic_test`;
  - e não pode ser o mesmo (host, porta e nome) da `DATABASE_URL` ou da `DIRECT_URL`.
- **Preparo** (`npm run test:int:db`, também no começo do `npm run test:int` e do `npm run start:test`). Pode rodar de novo:
  1. cria o banco, se faltar;
  2. aplica as migrations;
  3. garante o papel `daskclinic_test_app`;
  4. tira a entrada de PUBLIC no banco.
- **Dados de exemplo:** só o `npm run start:test` os põe aqui, com o mesmo seed do `daskclinic` (doc do backend, seção 11).
- **Ajudantes dos testes** (`src/test/integration/`):
  - `setup-env.ts` troca a `DATABASE_URL` e a `DIRECT_URL` pela URL do banco de teste antes de qualquer import;
  - `test-prisma.ts` tem o `createTestPrisma()` (superusuário) e o `createAppRolePrisma()` (papel dos testes);
  - `test-pg.ts` tem o `connectTestClient()`, o `inRollback()` (transação que sempre volta atrás) e o `sqlState()`.
- **Papéis provisórios:** os testes criam papéis só dentro de uma transação que volta atrás, ou criam e apagam no mesmo arquivo. Eles nunca rodam o `db:role`, que mudaria a senha do `daskclinic_app` de verdade.

## 10. Comandos

Todos rodam dentro de `backend/`.

| Comando | O que faz |
|---|---|
| `npm run setup` | cria o `.env`, se faltar, o papel da API e as tabelas (seção 2) |
| `npm run seed` | grava os dados de exemplo no banco da `DIRECT_URL` (doc do backend, seção 11) |
| `npm run db:role` | cria ou atualiza o papel `daskclinic_app` com a senha da `DATABASE_URL` |
| `npx prisma migrate deploy` | aplica as migrations pendentes no banco da `DIRECT_URL` |
| `npx prisma migrate status` | diz se o banco está em dia com as migrations |
| `npx prisma generate` | gera o cliente do Prisma (o `npm ci` já roda) |
| `npm run test:int` | prepara o `daskclinic_test` e roda os testes de integração, em série |
| `npm run test:int:db` | só prepara o `daskclinic_test` |

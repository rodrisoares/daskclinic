# DaskClinic

Sistema online (SaaS) de gestão para clínicas de estética: agenda, pacientes, atendimento, financeiro e vendas. Cada clínica tem os seus dados isolados das demais, e o paciente não tem login: ele usa só os links públicos da clínica.

> **Situação:** em construção. Hoje o repositório tem a estrutura da API e do front, com as checagens e os testes, e as duas partes já conversam entre si e com o banco. O front abre no site de vendas e já tem o cadastro da clínica, o login, o Início, o Meu perfil, os avisos, a equipe, o plano, o passo a passo inicial da clínica, as configurações, os serviços, os profissionais, os pacientes e o painel da plataforma, com o acesso de suporte. As outras telas de dentro aparecem como "em construção".

## Tecnologias

- **API** (`backend/`): NestJS 11 sobre Fastify 5, em TypeScript 6. Testes com Jest.
- **Front** (`frontend/`): React 19, Vite 8, Tailwind CSS 4 e shadcn/ui com Base UI, em TypeScript 6. Testes com Vitest e Testing Library.
- **Banco:** PostgreSQL 16 com Prisma 7. Cada clínica é isolada no próprio banco (Row Level Security).
- **Nas duas pastas:** TypeScript estrito, ESLint e Prettier.

## Pastas

```
backend/          API (porta 3002, rotas sob /api)
frontend/         telas (porta 5173)
docs/             especificação, modelo do banco e documentação técnica
mockup-registro/  cópia das telas do mockup que não foram escolhidas
```

Vai só testar, numa máquina com Windows? Siga o [guia de instalação](docs/guia-de-instalacao.md), que explica cada passo. O resto deste arquivo é para quem já programa.

## O que instalar

- **Node.js 22.22.2** ou mais novo, com o npm 10.
- **Git.**
- **PostgreSQL 16,** de um destes jeitos:
  - pelo **Docker**, com o `docker-compose.yml` da raiz;
  - ou **instalado na máquina**, com um banco vazio chamado `daskclinic` e a senha do usuário `postgres` em mãos. As extensões que o sistema usa (`unaccent` e `pg_trgm`) já vêm com ele.

## Como rodar

### Primeira vez: o banco

**Com o Docker,** na raiz:

```
docker compose up -d --wait
cd backend
npm ci
npm run setup
npm run seed
```

O `setup` cria o `backend/.env` com a senha e as chaves do login sorteadas, cria o papel da API e aplica as migrations. Ele pode rodar de novo e nunca muda um `.env` que já existe. Se a porta 5432 estiver ocupada, ponha `DB_PORT=5434` num `.env` na raiz antes de começar.

**Com o PostgreSQL instalado na máquina,** dentro de `backend/`:

1. Copie o `.env.example` para `.env` e preencha as duas senhas e as duas chaves do login.
   - Na `DATABASE_URL`, escolha uma senha forte para o papel `daskclinic_app`, que a API usa.
   - Na `DIRECT_URL`, ponha a senha do `postgres`.
   - Depois do `npm ci`, rode `npm run secrets` e troque as linhas `JWT_SECRET` e `TWO_FACTOR_ENCRYPTION_KEY` pelas que ele mostrar.
   - O `.env` fica fora do git.
2. Instale as dependências e prepare o banco:

```
npm ci
npm run secrets
npm run db:role
npx prisma migrate deploy
```

O `db:role` cria o papel `daskclinic_app`, sem superusuário, com a senha da `DATABASE_URL`. O `migrate deploy` aplica as migrations. Os dois podem rodar de novo sem problema.

### Dados de exemplo

O `npm run seed`, em `backend/`, põe no banco os dados fictícios para testar. Hoje são oito clínicas, uma em cada situação da assinatura, e as contas de cada papel, com a senha no [guia de instalação](docs/guia-de-instalacao.md#contas-de-exemplo). Os outros dados entram junto com cada funcionalidade. Rodar de novo volta os exemplos ao original e não mexe no que foi cadastrado à mão. Ele só grava num banco da própria máquina.

### Dia a dia

API, num terminal:

```
cd backend
npm run start:dev
```

Ela sobe em `http://localhost:3002`, com as rotas sob `/api`. Para usar outra porta, defina a variável `PORT`. Se o banco não responder ou o `.env` estiver errado, ela não sobe e diz o motivo. Para conferir se ela está no ar e falando com o banco, abra `http://localhost:3002/api/health`.

Front, em outro terminal:

```
cd frontend
npm ci
npm run dev
```

Ele sobe em `http://localhost:5173`, que abre o site de vendas. O login fica em `/entrar`. Abra pelo endereço `localhost`, porque o `127.0.0.1` não responde. Para usar outra porta, rode `npm run dev -- --port 5183`, por exemplo, e ponha o endereço novo no `CORS_ORIGIN` da API: ela só aceita chamadas do endereço do front.

Se a API estiver em outra porta, copie o `frontend/.env.example` para `.env` e mude o `VITE_API_URL`.

## Checagens

Rodam dentro de `backend/` e de `frontend/`:

| O que confere | API (`backend/`) | Front (`frontend/`) |
|---|---|---|
| Tipos | `npm run typecheck` | `npm run typecheck` |
| Padrões do código | `npm run lint` | `npm run lint` |
| Testes | `npm test` | `npm run test:run` |
| Testes no banco (`daskclinic_test`) | `npm run test:int` | — |
| Cobertura dos testes, com piso na API | `npm run test:cov` | `npm run test:coverage` |
| Formatação (Prettier) | `npm run format` | `npm run format` |
| Falhas conhecidas nas dependências | `npm run audit` | `npm run audit` |

Para testar pelo navegador sem mexer no banco de desenvolvimento, suba a API de teste, em `backend/`, com `npm run start:test`. Ela usa o banco `daskclinic_test`, já com os dados de exemplo, e a porta 3012, e aceita o front em `http://localhost:5183`. Encerre-a antes de rodar o `npm run test:int`.

## Documentação

- [`docs/guia-de-instalacao.md`](docs/guia-de-instalacao.md): como rodar o projeto do zero, passo a passo, no Windows.
- [`docs/especificacao.md`](docs/especificacao.md): o que o sistema faz e como deve se comportar.
- [`docs/database/modelo-geral.md`](docs/database/modelo-geral.md): as tabelas, as ligações e o isolamento entre clínicas.
- [`docs/backend/backend-documentacao-tecnica.md`](docs/backend/backend-documentacao-tecnica.md) e [`docs/frontend/frontend-documentacao-tecnica.md`](docs/frontend/frontend-documentacao-tecnica.md): como cada pasta é montada, os comandos e os testes.
- [`docs/database/banco-de-dados-documentacao-tecnica.md`](docs/database/banco-de-dados-documentacao-tecnica.md): as conexões, os papéis, as funções, as migrations e o banco de teste.
- [`mockup-registro/`](mockup-registro/): o registro das telas que não foram escolhidas, só para consulta.

## Convenções

- Nomes no código em inglês. Comentários e textos da tela em português.
- Datas, valores, CPF, CNPJ e telefone no padrão brasileiro.
- Fim de linha LF em todo o repositório (veja o `.gitattributes`).
- Mensagens de commit numa linha, em minúscula e sem acento, como `feat(backend): ...`, `feat(frontend): ...`, `test(frontend): ...` ou `fix(...)`.

import { escapeIdentifier, escapeLiteral } from 'pg';
import {
  databaseName,
  decodeComponent,
  parseDatabaseUrl,
} from './database-url';

/**
 * Papel do PostgreSQL que a API usa. Ele não é superusuário e não tem
 * BYPASSRLS: o Postgres não aplica o RLS a quem tem um dos dois, mesmo com
 * FORCE ROW LEVEL SECURITY. O nome é só da DaskClinic, porque um papel vale
 * para o servidor inteiro, e outro sistema no mesmo Postgres tem o seu.
 */
export const APP_ROLE = 'daskclinic_app';

/** Os atributos do papel conectado que fazem o Postgres ignorar o RLS. */
export type RoleFlags = { rolsuper: boolean; rolbypassrls: boolean };

/**
 * Por que o papel conectado não serve para a API, ou `null` quando serve. A
 * API não sobe com um papel que passe por cima do RLS, em nenhum ambiente.
 */
export function appRoleProblem(role: RoleFlags | undefined): string | null {
  if (!role) {
    return 'o papel da DATABASE_URL não aparece no banco.';
  }
  if (role.rolsuper) {
    return `a DATABASE_URL usa um superusuário, e o Postgres ignora o RLS para ele. Use o papel ${APP_ROLE} (npm run db:role).`;
  }
  if (role.rolbypassrls) {
    return `o papel da DATABASE_URL tem BYPASSRLS, e o Postgres ignora o RLS para ele. Use o papel ${APP_ROLE} (npm run db:role).`;
  }
  return null;
}

/** O papel e a senha da API, tirados da DATABASE_URL. */
export type AppRoleCredentials = {
  role: string;
  password: string;
  database: string;
  url: URL;
};

/**
 * Lê da DATABASE_URL o papel da API e a senha dele. O papel tem de ser o
 * `daskclinic_app`, e a senha não pode faltar. Nenhuma mensagem repete a
 * senha.
 */
export function appRoleFromDatabaseUrl(
  value: string | undefined,
): AppRoleCredentials {
  if (!value?.trim()) {
    throw new Error(
      `DATABASE_URL não definida. Copie o backend/.env.example para backend/.env e ponha nela o papel ${APP_ROLE} e a senha escolhida para ele.`,
    );
  }
  const url = parseDatabaseUrl(value.trim(), 'DATABASE_URL');
  const role = decodeComponent(url.username);
  if (role !== APP_ROLE) {
    throw new Error(
      `A DATABASE_URL usa o papel "${role}", e a API usa o papel ${APP_ROLE}. Troque o usuário da DATABASE_URL.`,
    );
  }
  const password = decodeComponent(url.password);
  if (password === '') {
    throw new Error(
      `A DATABASE_URL não tem a senha do papel ${APP_ROLE}. Escolha uma e ponha depois do usuário: ${APP_ROLE}:senha@...`,
    );
  }
  return { role, password, database: databaseName(url), url };
}

/**
 * Tira do papel o UPDATE e o DELETE das tabelas só de inclusão, as que têm o
 * gatilho `reject_update_delete()` (posto pelo `make_insert_only()` das
 * migrations). Roda depois do GRANT em todas as tabelas, que devolveria essas
 * permissões. Num banco ainda sem as migrations, não faz nada.
 */
export function insertOnlyRevokeStatement(role: string): string {
  return `DO $revoke$
DECLARE
  target regclass;
BEGIN
  FOR target IN
    SELECT DISTINCT t.tgrelid::regclass
      FROM pg_trigger t
      JOIN pg_proc p ON p.oid = t.tgfoid
      JOIN pg_namespace pn ON pn.oid = p.pronamespace
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace cn ON cn.oid = c.relnamespace
     WHERE NOT t.tgisinternal
       AND pn.nspname = 'public' AND p.proname = 'reject_update_delete'
       AND cn.nspname = 'public'
  LOOP
    EXECUTE format('REVOKE UPDATE, DELETE ON %s FROM %I', target, ${escapeLiteral(role)});
  END LOOP;
END
$revoke$`;
}

/**
 * Permissões do papel da API num banco: entrar, usar o esquema `public` e
 * ler e gravar as tabelas, sem criar nem mudar a estrutura. Vale para as
 * tabelas de hoje e para as que as próximas migrations criarem (as do
 * `owner`, o papel que roda as migrations). Nas tabelas só de inclusão, o
 * papel fica só com SELECT e INSERT.
 */
export function appRoleAccessStatements(options: {
  role: string;
  database: string;
  owner: string;
}): string[] {
  const role = escapeIdentifier(options.role);
  const owner = escapeIdentifier(options.owner);
  return [
    `GRANT CONNECT ON DATABASE ${escapeIdentifier(options.database)} TO ${role}`,
    `GRANT USAGE ON SCHEMA public TO ${role}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`,
    `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`,
    `ALTER DEFAULT PRIVILEGES FOR ROLE ${owner} IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO ${role}`,
    insertOnlyRevokeStatement(options.role),
  ];
}

/** Atributos fixos do papel da API: entra no banco e nada além disso. */
const APP_ROLE_ATTRIBUTES =
  'LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION';

/**
 * Os comandos que criam (ou atualizam) o papel da API com a senha da
 * DATABASE_URL e dão a ele as permissões do banco. Também tiram de todos os
 * outros papéis (PUBLIC) a entrada no banco: só o dono, os superusuários e o
 * papel da API entram.
 */
export function appRoleStatements(options: {
  role: string;
  password: string;
  database: string;
  owner: string;
  exists: boolean;
}): string[] {
  const verb = options.exists ? 'ALTER' : 'CREATE';
  return [
    `${verb} ROLE ${escapeIdentifier(options.role)} ${APP_ROLE_ATTRIBUTES} PASSWORD ${escapeLiteral(options.password)}`,
    `REVOKE CONNECT, TEMPORARY ON DATABASE ${escapeIdentifier(options.database)} FROM PUBLIC`,
    ...appRoleAccessStatements(options),
  ];
}

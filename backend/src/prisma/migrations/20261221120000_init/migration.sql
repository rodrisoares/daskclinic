-- Extensões e funções de apoio do banco. Esta migration não cria tabelas: elas
-- chegam com as funcionalidades, cada uma com a sua política de RLS.

-- ---------------------------------------------------------------------------
-- Extensões
-- ---------------------------------------------------------------------------
-- Busca que ignora acentos (unaccent) e acha por parte do texto, com índice
-- (pg_trgm). As duas vêm com o PostgreSQL.
CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA public;

-- ---------------------------------------------------------------------------
-- GUCs do RLS
-- ---------------------------------------------------------------------------
-- A API grava estes valores em cada transação, com set_config(..., true), e as
-- políticas das tabelas os leem por estas funções. Valor ausente ou vazio vira
-- NULL, e uma comparação com NULL nunca libera uma linha: sem contexto, o banco
-- nega.

CREATE FUNCTION public.app_user_id() RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(current_setting('app.user_id', true), '') $$;

COMMENT ON FUNCTION public.app_user_id() IS
  'Usuário logado (GUC app.user_id), ou NULL sem contexto.';

CREATE FUNCTION public.app_clinic_id() RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT NULLIF(current_setting('app.clinic_id', true), '') $$;

COMMENT ON FUNCTION public.app_clinic_id() IS
  'Clínica ativa (GUC app.clinic_id), ou NULL sem contexto.';

-- Só os papéis da plataforma que existem contam. Qualquer outro texto vira
-- NULL, para um valor inesperado nunca abrir as tabelas da plataforma.
CREATE FUNCTION public.app_platform_role() RETURNS text
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$
    SELECT CASE
      WHEN current_setting('app.platform_role', true)
        IN ('SUPER_ADMIN', 'ATTENDANT', 'SYSTEM')
      THEN current_setting('app.platform_role', true)
    END
  $$;

COMMENT ON FUNCTION public.app_platform_role() IS
  'Papel na plataforma (GUC app.platform_role): SUPER_ADMIN, ATTENDANT, SYSTEM ou NULL.';

-- Acesso de suporte ("ver como"): só o texto 'true' liga.
CREATE FUNCTION public.app_support_access() RETURNS boolean
  LANGUAGE sql STABLE PARALLEL SAFE
  AS $$ SELECT current_setting('app.support_access', true) IS NOT DISTINCT FROM 'true' $$;

COMMENT ON FUNCTION public.app_support_access() IS
  'Acesso de suporte ligado (GUC app.support_access = ''true''); falso em qualquer outro caso.';

-- ---------------------------------------------------------------------------
-- Busca sem acento
-- ---------------------------------------------------------------------------
-- unaccent() é STABLE, porque depende do dicionário, e um índice só aceita
-- função IMMUTABLE. Esta versão fixa o dicionário, como sugere a documentação
-- do PostgreSQL, e qualifica os nomes para funcionar com qualquer search_path,
-- inclusive o vazio do pg_dump e do pg_restore.
CREATE FUNCTION public.immutable_unaccent(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT public.unaccent('public.unaccent'::regdictionary, $1) $$;

COMMENT ON FUNCTION public.immutable_unaccent(text) IS
  'unaccent com o dicionário fixo, aceita em índice.';

-- Texto pronto para a busca: sem acento, em minúsculas, sem espaços nas pontas
-- e com os espaços repetidos juntados ("  JOSÉ  da Conceição " vira
-- "jose da conceicao"). Serve na consulta e no índice com gin_trgm_ops.
CREATE FUNCTION public.normalize_for_search(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT btrim(regexp_replace(lower(public.immutable_unaccent($1)), '\s+', ' ', 'g')) $$;

COMMENT ON FUNCTION public.normalize_for_search(text) IS
  'Texto da busca: sem acento, em minúsculas e com os espaços normalizados.';

-- ---------------------------------------------------------------------------
-- Tabelas só de inclusão
-- ---------------------------------------------------------------------------
-- Gatilho das tabelas de histórico que nunca mudam, como a auditoria. Recusa
-- UPDATE e DELETE para qualquer papel, inclusive o superusuário. Uso:
--   CREATE TRIGGER "Tabela_insert_only" BEFORE UPDATE OR DELETE ON "Tabela"
--     FOR EACH ROW EXECUTE FUNCTION public.reject_update_delete();
CREATE FUNCTION public.reject_update_delete() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  RAISE EXCEPTION 'A tabela "%" só aceita inclusão: % recusado.', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

COMMENT ON FUNCTION public.reject_update_delete() IS
  'Gatilho das tabelas só de inclusão: recusa UPDATE e DELETE.';

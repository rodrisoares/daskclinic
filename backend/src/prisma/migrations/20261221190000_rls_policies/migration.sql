-- Políticas de RLS de cada tipo de tabela e tabelas só de inclusão. Esta
-- migration não cria tabelas: a migration de cada tabela nova chama estas
-- funções logo depois do CREATE TABLE, por exemplo:
--
--   SELECT public.enable_rls('"Patient"', 'C');
--   SELECT public.enable_rls('"Clinic"', 'CP', 'id');
--   SELECT public.make_insert_only('"AuditLog"');
--
-- O teste do catálogo (`rls-catalog.int-spec.ts`) confere no banco que cada
-- tabela ficou com a política exata do tipo dela.

-- ---------------------------------------------------------------------------
-- Política de cada tipo
-- ---------------------------------------------------------------------------
-- Liga e força o RLS na tabela e cria as políticas do tipo, como no modelo
-- geral do banco:
--
-- | Tipo | Lê                                       | Grava                          |
-- |------|------------------------------------------|--------------------------------|
-- | C    | a clínica do contexto                    | a mesma                        |
-- | CC   | a regra C, fora do acesso de suporte     | a mesma                        |
-- | CP   | a regra C, ou qualquer papel da plataforma | a regra C, SUPER_ADMIN ou SYSTEM |
-- | U    | o usuário do contexto, ou a plataforma   | só o usuário do contexto       |
-- | P    | todos, até antes do login                | só o SUPER_ADMIN               |
-- | PO   | qualquer papel da plataforma             | o mesmo                        |
--
-- O tipo T (por token, antes do login) fica sem RLS e não passa por aqui.
--
-- A coluna do dono é o "clinicId" (C, CC e CP) ou o "userId" (U). Outra
-- coluna vai no terceiro argumento, como o "id" na própria "Clinic".
--
-- As políticas têm nomes fixos (rls_all, rls_read e rls_write), e a função
-- pode rodar de novo na mesma tabela: ela troca as três pelas do tipo e não
-- mexe em nenhuma outra política.
CREATE FUNCTION public.enable_rls(
  target regclass,
  table_type text,
  key_column text DEFAULT NULL
) RETURNS void
  LANGUAGE plpgsql
  SET search_path = pg_catalog, pg_temp
  AS $$
DECLARE
  owner_rule text;
  platform_reads constant text := 'public.app_platform_role() IS NOT NULL';
BEGIN
  IF table_type IS NULL OR table_type NOT IN ('C', 'CC', 'CP', 'U', 'P', 'PO') THEN
    RAISE EXCEPTION 'Tipo de RLS inválido: "%". Use C, CC, CP, U, P ou PO (o tipo T fica sem RLS).',
      coalesce(table_type, 'NULL')
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF table_type IN ('P', 'PO') THEN
    IF key_column IS NOT NULL THEN
      RAISE EXCEPTION 'O tipo % não tem coluna de dono, e veio "%".', table_type, key_column
        USING ERRCODE = 'invalid_parameter_value';
    END IF;
  ELSE
    key_column := coalesce(key_column, CASE table_type WHEN 'U' THEN 'userId' ELSE 'clinicId' END);
    IF NOT EXISTS (
      SELECT 1 FROM pg_attribute
       WHERE attrelid = target AND attname = key_column
         AND attnum > 0 AND NOT attisdropped
    ) THEN
      RAISE EXCEPTION 'A tabela % não tem a coluna "%", que a regra do tipo % usa.',
        target, key_column, table_type
        USING ERRCODE = 'undefined_column';
    END IF;
    owner_rule := format(
      '%I = public.%s()',
      key_column,
      CASE table_type WHEN 'U' THEN 'app_user_id' ELSE 'app_clinic_id' END
    );
  END IF;

  EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', target);
  EXECUTE format('ALTER TABLE %s FORCE ROW LEVEL SECURITY', target);
  EXECUTE format('DROP POLICY IF EXISTS rls_all ON %s', target);
  EXECUTE format('DROP POLICY IF EXISTS rls_read ON %s', target);
  EXECUTE format('DROP POLICY IF EXISTS rls_write ON %s', target);

  -- rls_all vale para tudo. Onde a leitura é mais larga que a gravação, o
  -- rls_read abre só o SELECT, e o rls_write (FOR ALL) guarda a gravação: no
  -- SELECT, o Postgres soma as duas, e a gravação já cabe na leitura.
  CASE table_type
    WHEN 'C' THEN
      EXECUTE format('CREATE POLICY rls_all ON %s USING (%s) WITH CHECK (%s)',
        target, owner_rule, owner_rule);
    WHEN 'CC' THEN
      EXECUTE format('CREATE POLICY rls_all ON %s USING (%s) WITH CHECK (%s)',
        target,
        owner_rule || ' AND NOT public.app_support_access()',
        owner_rule || ' AND NOT public.app_support_access()');
    WHEN 'CP' THEN
      EXECUTE format('CREATE POLICY rls_read ON %s FOR SELECT USING (%s)',
        target, owner_rule || ' OR ' || platform_reads);
      EXECUTE format('CREATE POLICY rls_write ON %s USING (%s) WITH CHECK (%s)',
        target,
        owner_rule || ' OR public.app_platform_role() IN (''SUPER_ADMIN'', ''SYSTEM'')',
        owner_rule || ' OR public.app_platform_role() IN (''SUPER_ADMIN'', ''SYSTEM'')');
    WHEN 'U' THEN
      EXECUTE format('CREATE POLICY rls_read ON %s FOR SELECT USING (%s)',
        target, owner_rule || ' OR ' || platform_reads);
      EXECUTE format('CREATE POLICY rls_write ON %s USING (%s) WITH CHECK (%s)',
        target, owner_rule, owner_rule);
    WHEN 'P' THEN
      EXECUTE format('CREATE POLICY rls_read ON %s FOR SELECT USING (true)', target);
      EXECUTE format('CREATE POLICY rls_write ON %s USING (%s) WITH CHECK (%s)',
        target,
        'public.app_platform_role() = ''SUPER_ADMIN''',
        'public.app_platform_role() = ''SUPER_ADMIN''');
    WHEN 'PO' THEN
      EXECUTE format('CREATE POLICY rls_all ON %s USING (%s) WITH CHECK (%s)',
        target, platform_reads, platform_reads);
  END CASE;
END;
$$;

COMMENT ON FUNCTION public.enable_rls(regclass, text, text) IS
  'Liga e força o RLS e cria as políticas do tipo (C, CC, CP, U, P ou PO). Uso nas migrations.';

-- ---------------------------------------------------------------------------
-- Tabelas só de inclusão
-- ---------------------------------------------------------------------------
-- Para as tabelas que nunca mudam, como a auditoria: põe o gatilho que recusa
-- UPDATE e DELETE (reject_update_delete, da migration inicial) e tira essas
-- permissões, e a de TRUNCATE, de todos os papéis que as têm, menos o dono.
-- O papel da API fica com INSERT e SELECT. Pode rodar de novo.
--
-- O ALTER DEFAULT PRIVILEGES dá UPDATE e DELETE ao papel da API em toda
-- tabela nova, por isso a função roda depois do CREATE TABLE. O db:role e o
-- preparo do banco de teste também tiram de novo essas permissões das tabelas
-- que têm o gatilho (`appRoleAccessStatements`).
CREATE FUNCTION public.make_insert_only(target regclass) RETURNS void
  LANGUAGE plpgsql
  SET search_path = pg_catalog, pg_temp
  AS $$
DECLARE
  trigger_name text;
  grantee text;
BEGIN
  SELECT relname || '_insert_only' INTO trigger_name FROM pg_class WHERE oid = target;

  EXECUTE format('DROP TRIGGER IF EXISTS %I ON %s', trigger_name, target);
  EXECUTE format(
    'CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %s FOR EACH ROW EXECUTE FUNCTION public.reject_update_delete()',
    trigger_name, target
  );

  FOR grantee IN
    SELECT DISTINCT CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(r.rolname) END
      FROM pg_class c
     CROSS JOIN LATERAL aclexplode(c.relacl) AS acl
      LEFT JOIN pg_roles r ON r.oid = acl.grantee
     WHERE c.oid = target
       AND acl.grantee <> c.relowner
       AND acl.privilege_type IN ('UPDATE', 'DELETE', 'TRUNCATE')
  LOOP
    EXECUTE format('REVOKE UPDATE, DELETE, TRUNCATE ON %s FROM %s', target, grantee);
  END LOOP;
END;
$$;

COMMENT ON FUNCTION public.make_insert_only(regclass) IS
  'Tabela só de inclusão: gatilho contra UPDATE e DELETE, e só o dono com essas permissões. Uso nas migrations.';

-- As duas só servem nas migrations. O papel da API nem conseguiria usá-las,
-- porque só o dono da tabela muda o RLS, mas fica sem acesso a elas.
REVOKE EXECUTE ON FUNCTION public.enable_rls(regclass, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.make_insert_only(regclass) FROM PUBLIC;

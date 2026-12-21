import {
  APP_ROLE,
  appRoleAccessStatements,
  appRoleFromDatabaseUrl,
  appRoleProblem,
  appRoleStatements,
  insertOnlyRevokeStatement,
} from './app-role';

describe('appRoleProblem', () => {
  it('aceita um papel sem superusuário e sem BYPASSRLS', () => {
    expect(appRoleProblem({ rolsuper: false, rolbypassrls: false })).toBeNull();
  });

  it('recusa o superusuário', () => {
    expect(appRoleProblem({ rolsuper: true, rolbypassrls: false })).toContain(
      'superusuário',
    );
  });

  it('recusa o papel com BYPASSRLS', () => {
    expect(appRoleProblem({ rolsuper: false, rolbypassrls: true })).toContain(
      'BYPASSRLS',
    );
  });

  it('recusa quando o papel não aparece', () => {
    expect(appRoleProblem(undefined)).toContain('não aparece');
  });
});

describe('appRoleFromDatabaseUrl', () => {
  it('lê o papel, a senha com códigos e o banco', () => {
    const app = appRoleFromDatabaseUrl(
      'postgresql://daskclinic_app:a%40b%3A%23c@localhost:5432/daskclinic',
    );

    expect(app.role).toBe(APP_ROLE);
    expect(app.password).toBe('a@b:#c');
    expect(app.database).toBe('daskclinic');
  });

  it.each([undefined, '', '  '])('recusa a URL ausente (%p)', (value) => {
    expect(() => appRoleFromDatabaseUrl(value)).toThrow(
      'DATABASE_URL não definida',
    );
  });

  it('recusa outro papel, como o superusuário', () => {
    expect(() =>
      appRoleFromDatabaseUrl('postgresql://postgres:x@localhost/daskclinic'),
    ).toThrow('usa o papel "postgres"');
  });

  it('recusa a URL sem senha', () => {
    expect(() =>
      appRoleFromDatabaseUrl(
        'postgresql://daskclinic_app@localhost/daskclinic',
      ),
    ).toThrow('não tem a senha');
  });

  it('nunca repete a senha nas mensagens', () => {
    const bad = [
      'postgresql://postgres:segredo123@localhost/daskclinic',
      'postgresql://daskclinic_app:segredo123@localhost',
      'postgresql://daskclinic_app:segredo%ZZ123@localhost/daskclinic',
    ];
    for (const value of bad) {
      expect(() => appRoleFromDatabaseUrl(value)).toThrow();
      try {
        appRoleFromDatabaseUrl(value);
      } catch (err) {
        expect((err as Error).message).not.toContain('segredo');
      }
    }
  });
});

describe('appRoleAccessStatements', () => {
  it('dá entrada, uso do esquema e leitura e escrita, sem DDL', () => {
    const sql = appRoleAccessStatements({
      role: 'daskclinic_app',
      database: 'daskclinic',
      owner: 'postgres',
    });

    expect(sql).toEqual([
      'GRANT CONNECT ON DATABASE "daskclinic" TO "daskclinic_app"',
      'GRANT USAGE ON SCHEMA public TO "daskclinic_app"',
      'GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO "daskclinic_app"',
      'GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO "daskclinic_app"',
      'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "daskclinic_app"',
      'ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "daskclinic_app"',
      insertOnlyRevokeStatement('daskclinic_app'),
    ]);
    expect(sql.join(' ')).not.toMatch(
      /\b(CREATE|TRUNCATE|REFERENCES|TRIGGER)\b/,
    );
  });

  it('termina tirando UPDATE e DELETE das tabelas só de inclusão, depois do GRANT em todas', () => {
    const sql = appRoleAccessStatements({
      role: 'daskclinic_app',
      database: 'daskclinic',
      owner: 'postgres',
    });

    expect(sql.at(-1)).toBe(insertOnlyRevokeStatement('daskclinic_app'));
    expect(sql.findIndex((s) => s.includes('ON ALL TABLES'))).toBeLessThan(
      sql.length - 1,
    );
  });

  it('protege os nomes com aspas', () => {
    const [connect] = appRoleAccessStatements({
      role: 'pa"pel',
      database: 'ba nco',
      owner: 'postgres',
    });

    expect(connect).toBe('GRANT CONNECT ON DATABASE "ba nco" TO "pa""pel"');
  });
});

describe('insertOnlyRevokeStatement', () => {
  it('acha as tabelas pelo gatilho reject_update_delete e tira só UPDATE e DELETE', () => {
    const sql = insertOnlyRevokeStatement('daskclinic_app');

    expect(sql).toMatch(/^DO \$revoke\$/);
    expect(sql).toContain("p.proname = 'reject_update_delete'");
    expect(sql).toContain(
      "EXECUTE format('REVOKE UPDATE, DELETE ON %s FROM %I', target, 'daskclinic_app');",
    );
    expect(sql).not.toMatch(/\b(INSERT|SELECT ON)\b/);
  });

  it('protege o nome do papel como texto, e o format() põe as aspas', () => {
    expect(insertOnlyRevokeStatement("pa'pel")).toContain(
      "target, 'pa''pel');",
    );
  });
});

describe('appRoleStatements', () => {
  const options = {
    role: APP_ROLE,
    password: "s3nh'a",
    database: 'daskclinic',
    owner: 'postgres',
  };

  it('cria o papel sem poderes, com a senha protegida', () => {
    const [create, revoke] = appRoleStatements({ ...options, exists: false });

    expect(create).toBe(
      `CREATE ROLE "daskclinic_app" LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD 's3nh''a'`,
    );
    expect(revoke).toBe(
      'REVOKE CONNECT, TEMPORARY ON DATABASE "daskclinic" FROM PUBLIC',
    );
  });

  it('atualiza o papel que já existe, com os mesmos atributos', () => {
    const [alter] = appRoleStatements({ ...options, exists: true });

    expect(alter).toMatch(
      /^ALTER ROLE "daskclinic_app" LOGIN NOSUPERUSER NOBYPASSRLS /,
    );
  });

  it('protege a senha com barra invertida', () => {
    const [create] = appRoleStatements({
      ...options,
      password: 'a\\b',
      exists: false,
    });

    expect(create).toContain(`PASSWORD  E'a\\\\b'`);
  });

  it('termina com as permissões do banco', () => {
    const sql = appRoleStatements({ ...options, exists: false });

    expect(sql.slice(2)).toEqual(appRoleAccessStatements(options));
  });
});

import {
  DEFAULT_KEY_COLUMN,
  expectedPolicies,
  quoteColumn,
} from './rls-policies';

describe('políticas esperadas de cada tipo', () => {
  it('C: a clínica do contexto lê e grava', () => {
    expect(expectedPolicies('C')).toEqual([
      {
        name: 'rls_all',
        cmd: 'ALL',
        using: '("clinicId" = app_clinic_id())',
        check: '("clinicId" = app_clinic_id())',
      },
    ]);
  });

  it('CC: a regra C, e nada no acesso de suporte', () => {
    const rule =
      '(("clinicId" = app_clinic_id()) AND (NOT app_support_access()))';

    expect(expectedPolicies('CC')).toEqual([
      { name: 'rls_all', cmd: 'ALL', using: rule, check: rule },
    ]);
  });

  it('CP: a plataforma lê todas, e só o SUPER_ADMIN e o SYSTEM gravam', () => {
    const write =
      "((\"clinicId\" = app_clinic_id()) OR (app_platform_role() = ANY (ARRAY['SUPER_ADMIN'::text, 'SYSTEM'::text])))";

    expect(expectedPolicies('CP')).toEqual([
      {
        name: 'rls_read',
        cmd: 'SELECT',
        using:
          '(("clinicId" = app_clinic_id()) OR (app_platform_role() IS NOT NULL))',
        check: null,
      },
      { name: 'rls_write', cmd: 'ALL', using: write, check: write },
    ]);
  });

  it('U: a conta grava a dela, e a plataforma só lê', () => {
    expect(expectedPolicies('U')).toEqual([
      {
        name: 'rls_read',
        cmd: 'SELECT',
        using:
          '(("userId" = app_user_id()) OR (app_platform_role() IS NOT NULL))',
        check: null,
      },
      {
        name: 'rls_write',
        cmd: 'ALL',
        using: '("userId" = app_user_id())',
        check: '("userId" = app_user_id())',
      },
    ]);
  });

  it('P: todos leem, e só o SUPER_ADMIN grava', () => {
    const write = "(app_platform_role() = 'SUPER_ADMIN'::text)";

    expect(expectedPolicies('P')).toEqual([
      { name: 'rls_read', cmd: 'SELECT', using: 'true', check: null },
      { name: 'rls_write', cmd: 'ALL', using: write, check: write },
    ]);
  });

  it('PO: só a plataforma', () => {
    const rule = '(app_platform_role() IS NOT NULL)';

    expect(expectedPolicies('PO')).toEqual([
      { name: 'rls_all', cmd: 'ALL', using: rule, check: rule },
    ]);
  });

  it('usa a coluna do dono dada, como o id da Clinic', () => {
    const [read] = expectedPolicies('CP', 'id');

    expect(read.using).toBe(
      '((id = app_clinic_id()) OR (app_platform_role() IS NOT NULL))',
    );
  });

  it('as colunas padrão são clinicId e userId, e P e PO não têm', () => {
    expect(DEFAULT_KEY_COLUMN).toEqual({
      C: 'clinicId',
      CC: 'clinicId',
      CP: 'clinicId',
      U: 'userId',
      P: null,
      PO: null,
    });
  });

  it('recusa coluna do dono em P e PO, e a falta dela nos outros', () => {
    expect(() => expectedPolicies('P', 'clinicId')).toThrow(
      'O tipo P não tem coluna de dono.',
    );
    expect(() => expectedPolicies('PO', 'id')).toThrow('PO');
    expect(() => expectedPolicies('C', null)).toThrow(
      'O tipo C precisa da coluna do dono.',
    );
    expect(() => expectedPolicies('U', '')).toThrow('U');
  });
});

describe('quoteColumn', () => {
  it.each([
    ['id', 'id'],
    ['clinic_id', 'clinic_id'],
    ['_x1', '_x1'],
    ['clinicId', '"clinicId"'],
    ['1a', '"1a"'],
    ['com espaço', '"com espaço"'],
    ['as"pas', '"as""pas"'],
  ])('%s vira %s, como no Postgres', (column, quoted) => {
    expect(quoteColumn(column)).toBe(quoted);
  });
});

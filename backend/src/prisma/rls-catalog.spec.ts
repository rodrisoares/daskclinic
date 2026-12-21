import {
  delegateName,
  PRISMA_MODELS,
  RLS_CATALOG,
  RLS_TABLE_TYPES,
  rlsDelegates,
} from './rls-catalog';

describe('catálogo do RLS', () => {
  it('tem os 7 tipos de tabela do modelo geral', () => {
    expect(Object.keys(RLS_TABLE_TYPES)).toEqual([
      'C',
      'CC',
      'CP',
      'U',
      'P',
      'PO',
      'T',
    ]);
  });

  it('cita só modelos que existem no schema.prisma, com um tipo conhecido', () => {
    const models = new Set(PRISMA_MODELS);
    const entries = Object.entries<string>(RLS_CATALOG);

    expect(entries.filter(([model]) => !models.has(model))).toEqual([]);
    expect(entries.filter(([, type]) => !(type in RLS_TABLE_TYPES))).toEqual(
      [],
    );
  });

  it('o nome do delegate é o do modelo com a primeira letra minúscula', () => {
    expect(delegateName('Clinic')).toBe('clinic');
    expect(delegateName('ClinicMember')).toBe('clinicMember');
    expect(delegateName('PostCareFollowUp')).toBe('postCareFollowUp');
  });

  it('o proxy embrulha todos os modelos, menos os do tipo T', () => {
    const delegates = rlsDelegates(
      ['Clinic', 'Patient', 'Session', 'PendingSignup', 'PriceTable'],
      {
        Clinic: 'CP',
        Patient: 'C',
        Session: 'U',
        PendingSignup: 'T',
        PriceTable: 'P',
      },
    );

    expect([...delegates].sort()).toEqual([
      'clinic',
      'patient',
      'priceTable',
      'session',
    ]);
  });

  it('um modelo que faltar no catálogo também é embrulhado', () => {
    expect([...rlsDelegates(['Anamnesis'], {})]).toEqual(['anamnesis']);
  });

  it('o padrão são os modelos do schema.prisma', () => {
    expect([...rlsDelegates()].sort()).toEqual(
      PRISMA_MODELS.filter(
        (model) =>
          (RLS_CATALOG as Record<string, string | undefined>)[model] !== 'T',
      )
        .map(delegateName)
        .sort(),
    );
  });
});

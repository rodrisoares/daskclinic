// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { patientView } from '@/test/patients';
import {
  ageOn,
  changesOf,
  EMPTY_PATIENT,
  linkedGuardian,
  patientSchema,
  typedAge,
  valuesOf,
} from './patient-form';
import type { PatientValues } from './patient-form';

const TODAY = '2026-12-26';
type Options = Omit<Parameters<typeof patientSchema>[0], 'today'>;

const values = (changes: Partial<PatientValues> = {}): PatientValues => ({
  ...EMPTY_PATIENT,
  name: 'Paula Nunes',
  phone: '(11) 97412-5530',
  ...changes,
});
const guardian: PatientValues['guardian'] = {
  name: 'Renata Dias',
  relationship: 'MOTHER',
  cpf: '111.444.777-35',
  phone: '(11) 93345-7781',
  link: null,
};
const MINOR = { birthDate: '11/12/2010', guardian };

/** Os erros, pelo caminho do campo. */
const problems = (
  changes: Partial<PatientValues>,
  options: Options = {},
): Record<string, string> => {
  const result = patientSchema({ today: TODAY, ...options }).safeParse(
    values(changes),
  );
  return Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [
      path.join('.'),
      message,
    ]),
  );
};
const parse = (changes: Partial<PatientValues>, options: Options = {}) =>
  patientSchema({ today: TODAY, ...options }).parse(values(changes));

describe('idade', () => {
  it('muda no dia do aniversário', () => {
    expect(ageOn('2008-12-26', TODAY)).toBe(18);
    expect(ageOn('2008-12-27', TODAY)).toBe(17);
  });

  it('só sai de uma data que existe, de 1900 até hoje', () => {
    expect(typedAge('26/12/2026', TODAY)).toBe(0);
    expect(typedAge('27/12/2026', TODAY)).toBeNull();
    expect(typedAge('31/12/1899', TODAY)).toBeNull();
    expect(typedAge('30/02/2000', TODAY)).toBeNull();
    expect(typedAge('', TODAY)).toBeNull();
  });
});

describe('campos', () => {
  it('aceita só nome e celular', () => {
    expect(parse({ name: '  Paula   Nunes ' })).toMatchObject({
      name: 'Paula Nunes',
      phone: '11974125530',
      cpf: null,
      guardian: null,
      origin: null,
    });
  });

  it.each([
    [{ name: 'Paula' }, { name: 'Escreva nome e sobrenome.' }],
    [{ name: 'Paula 123' }, { name: 'Escreva nome e sobrenome.' }],
    [{ name: `Paula ${'n'.repeat(120)}` }, { name: 'Use até 120 caracteres.' }],
    [
      { phone: '(11) 3456-7890' },
      { phone: 'Celular com DDD, por exemplo (11) 90000-0000.' },
    ],
    [{ phone: '' }, { phone: 'Celular com DDD, por exemplo (11) 90000-0000.' }],
    [{ cpf: '111.111.111-11' }, { cpf: 'CPF inválido. Confira os números.' }],
    [{ birthDate: '10/03' }, { birthDate: 'Use o formato dd/mm/aaaa.' }],
    [
      { birthDate: '10/03/2030' },
      { birthDate: 'Data de nascimento inválida.' },
    ],
    [{ email: 'paula@' }, { email: 'E-mail inválido. Confira o endereço.' }],
    [{ zipCode: '01310' }, { zipCode: 'CEP inválido. São 8 números.' }],
    [
      { otherAllergies: 'a'.repeat(301) },
      { otherAllergies: 'Use até 300 caracteres.' },
    ],
    [{ address: 'a'.repeat(201) }, { address: 'Use até 200 caracteres.' }],
    [{ notes: 'a'.repeat(2001) }, { notes: 'Use até 2000 caracteres.' }],
    [
      {
        origin: 'REFERRAL' as const,
        isOtherReferrer: true,
        referredByName: 'a'.repeat(121),
      },
      { referredByName: 'Use até 120 caracteres.' },
    ],
  ])('recusa %o', (changes, expected) => {
    expect(problems(changes)).toEqual(expected);
  });

  it('o rápido não confere nem manda o que não mostra', () => {
    const typed = { cpf: '1', birthDate: '1', email: 'x', zipCode: '1' };
    expect(problems(typed, { isQuick: true })).toEqual({});
  });

  it('quem indicou só vale com a origem "Indicação"', () => {
    const referrer = { id: 'juliana', name: 'Juliana Prado' };
    expect(parse({ origin: 'REFERRAL', referrer })).toMatchObject({
      referredByPatientId: 'juliana',
      referredByName: null,
    });
    expect(
      parse({
        ...{ origin: 'REFERRAL', referrer, isOtherReferrer: true },
        referredByName: ' Joana ',
      }),
    ).toMatchObject({ referredByPatientId: null, referredByName: 'Joana' });
    expect(parse({ origin: 'GOOGLE', referrer })).toMatchObject({
      referredByPatientId: null,
      referredByName: null,
    });
  });

  it('voltar a receber promoções pede a confirmação', () => {
    const options = { hadNoPromotions: true };
    expect(problems({}, options)).toHaveProperty('confirmedPromotions');
    expect(problems({ confirmedPromotions: true }, options)).toEqual({});
    expect(problems({ noPromotions: true }, options)).toEqual({});
  });
});

describe('menor de idade', () => {
  it('exige o responsável, e não o celular próprio', () => {
    expect(problems({ ...MINOR, phone: '' })).toEqual({});
    expect(problems({ birthDate: MINOR.birthDate, phone: '' })).toEqual({
      'guardian.name': 'Obrigatório para menor de idade.',
      'guardian.relationship': 'Obrigatório.',
      'guardian.cpf': 'Obrigatório para menor de idade.',
      'guardian.phone': 'Obrigatório para menor de idade.',
    });
  });

  it('confere os números do responsável', () => {
    expect(
      problems({
        ...MINOR,
        phone: '(11) 9',
        guardian: {
          ...guardian,
          ...{ name: 'a'.repeat(121), cpf: '123', phone: '119' },
        },
      }),
    ).toEqual({
      phone: 'Celular com DDD, por exemplo (11) 90000-0000.',
      'guardian.name': 'Use até 120 caracteres.',
      'guardian.cpf': 'CPF inválido.',
      'guardian.phone': 'Celular com DDD, por exemplo (11) 90000-0000.',
    });
  });

  it('o cadastro que já estava sem responsável pode seguir assim', () => {
    const options = { canMissGuardian: true };
    const { birthDate } = MINOR;
    expect(problems({ birthDate }, options)).toEqual({});
    expect(problems({ birthDate, phone: '' }, options)).toHaveProperty('phone');
    // Começou a preencher: precisa de todos.
    expect(
      problems(
        { birthDate, guardian: { ...EMPTY_PATIENT.guardian, name: 'Rê' } },
        options,
      ),
    ).toHaveProperty(['guardian.cpf']);
  });

  it('o responsável de um adulto não vai', () => {
    expect(parse({ guardian, birthDate: '10/03/1990' }).guardian).toBeNull();
  });

  it('a ligação com o cadastro cai quando os dados mudam', () => {
    const link = {
      id: 'renata',
      name: 'Renata Dias',
      ...{ cpf: '11144477735', phone: '11933457781' },
    };
    const linked = { ...guardian, link };
    expect(parse({ ...MINOR, guardian: linked }).guardian).toMatchObject({
      patientId: 'renata',
      cpf: '11144477735',
    });
    expect(linkedGuardian({ ...linked, name: 'Outra Pessoa' })).toBeNull();
    expect(linkedGuardian({ ...linked, phone: '(11) 90000-0000' })).toBeNull();
    expect(
      linkedGuardian({ ...linked, link: { ...link, cpf: null, phone: null } }),
    ).not.toBeNull();
  });
});

describe('o que mudou', () => {
  const saved = patientView({
    zipCode: '01310100',
    referredBy: { patientId: 'ana', name: 'Ana' },
    origin: 'REFERRAL',
    noPromotions: true,
    promotions: { at: '2026-12-01T15:00:00.000Z', by: 'Ana', via: null },
  });
  const edit = (changes: Partial<PatientValues>, patient = saved) =>
    changesOf(
      patient,
      patientSchema({
        today: TODAY,
        hadNoPromotions: patient.noPromotions,
      }).parse({
        ...valuesOf(patient),
        ...changes,
      }),
    );

  it('nada, se ninguém mexeu', () => {
    expect(edit({})).toEqual({});
  });

  it('a ordem das listas não conta', () => {
    const patient = patientView({
      health: {
        allergies: ['LATEX', 'IODINE'],
        ...{ otherAllergies: null, contraindications: [] },
      },
    });
    expect(edit({ allergies: ['IODINE', 'LATEX'] }, patient)).toEqual({});
  });

  it('só os campos mudados, e o vazio como nulo', () => {
    expect(edit({ zipCode: '', name: 'Juliana Prado Lima' })).toEqual({
      zipCode: null,
      name: 'Juliana Prado Lima',
    });
  });

  it('voltar a receber promoções leva a confirmação', () => {
    expect(edit({ noPromotions: false, confirmedPromotions: true })).toEqual({
      noPromotions: false,
      confirmedPromotions: true,
    });
  });

  it('o responsável vai inteiro, e só se mudou', () => {
    const patient = patientView({
      birthDate: '2010-12-11',
      guardian: {
        ...{ name: 'Renata Dias', cpf: '11144477735', phone: '11933457781' },
        ...{ relationship: 'MOTHER', patientId: 'renata' },
      },
    });
    const before = valuesOf(patient);
    expect(edit({}, patient)).toEqual({});
    expect(
      edit({ guardian: { ...before.guardian, name: 'Renata Lima' } }, patient),
    ).toMatchObject({ guardian: { name: 'Renata Lima', patientId: null } });
    // Aos 18, a data já encerra o responsável.
    expect(edit({ birthDate: '11/12/2000' }, patient)).toEqual({
      birthDate: '2000-12-11',
    });
  });

  it('quem indicou por nome volta para o campo do nome', () => {
    const patient = patientView({
      origin: 'REFERRAL',
      referredBy: { patientId: null, name: 'Joana' },
    });
    expect(valuesOf(patient)).toMatchObject({
      ...{ isOtherReferrer: true, referredByName: 'Joana', referrer: null },
    });
    expect(edit({}, patient)).toEqual({});
  });
});

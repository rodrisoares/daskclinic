// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { clinicProfile } from '@/test/clinic-settings';
import {
  isSlugFormat,
  pendingItems,
  profileDraft,
  profileSchema,
  slugLimitText,
  toProfileValues,
} from './clinic-profile';
import type { ProfileValues } from './clinic-profile';

const draftWith = (changes: Partial<ProfileValues>, saved = clinicProfile()) =>
  profileDraft(saved, { ...toProfileValues(saved), ...changes });

describe('o que muda nos dados da clínica', () => {
  it('sem mudança, não há nada a salvar', () => {
    expect(draftWith({})).toEqual({ changes: {}, rows: [], effects: [] });
  });

  it('espaço nas pontas e máscara não contam como mudança', () => {
    expect(
      draftWith({ name: ' Clínica Modelo ', phone: '11 98765-4321' }).rows,
    ).toEqual([]);
  });

  it('manda sem máscara e mostra com ela', () => {
    const { changes, rows } = draftWith({ phone: '(11) 91234-5678' });
    expect(changes).toEqual({ phone: '11912345678' });
    expect(rows).toEqual([
      {
        label: 'Telefone e WhatsApp',
        from: '(11) 98765-4321',
        to: '(11) 91234-5678',
      },
    ]);
  });

  it('o tipo e o número do documento vão juntos', () => {
    const { changes } = draftWith({ document: '19.131.243/0001-97' });
    expect(changes).toEqual({
      documentType: 'CNPJ',
      document: '19131243000197',
    });
  });

  it('apagar o documento apaga os dois, numa linha só', () => {
    const { changes, rows } = draftWith({ document: '' });
    expect(changes).toEqual({ documentType: null, document: null });
    expect(rows).toHaveLength(1);
    expect(rows[0].to).toBe('(vazio)');
  });

  it('trocar só o tipo de um documento vazio não é mudança', () => {
    const saved = clinicProfile({ documentType: null, document: null });
    expect(draftWith({ documentType: 'CPF' }, saved).rows).toEqual([]);
  });

  it('o nome no link diz o que para de abrir e quantas trocas restam', () => {
    const { effects } = draftWith({ slug: 'modelo' });
    expect(effects[0]).toContain('daskclinic.com.br/clinica-modelo para');
    expect(effects.join(' ')).toContain('restam 2 em 90 dias');
    const last = clinicProfile({ slugChange: { left: 1, nextAt: null } });
    expect(draftWith({ slug: 'modelo' }, last).effects.join(' ')).toContain(
      'última das 3 trocas',
    );
  });

  it('diz quando a próxima troca libera, no dia da clínica', () => {
    expect(
      slugLimitText('2027-03-10T02:00:00.000Z', 'America/Sao_Paulo'),
    ).toContain('09/03/2027');
  });
});

describe('o que é aceito', () => {
  const problems = (changes: Partial<ProfileValues>) =>
    profileSchema(toProfileValues(clinicProfile()))
      .safeParse({ ...toProfileValues(clinicProfile()), ...changes })
      .error?.issues.map(({ path }) => path[0]) ?? [];

  it('só o nome é obrigatório: o resto pode ficar vazio', () => {
    expect(
      problems({
        ...{ type: '', document: '', phone: '', postalCode: '', street: '' },
        ...{ number: '', complement: '', district: '', city: '', state: '' },
      }),
    ).toEqual([]);
    expect(problems({ name: '  ' })).toEqual(['name']);
  });

  it('o que foi preenchido precisa ser válido', () => {
    expect(problems({ document: '11.222.333/0001-00' })).toEqual(['document']);
    expect(problems({ documentType: 'CPF' })).toEqual(['document']);
    expect(problems({ phone: '(11) 9' })).toEqual(['phone']);
    expect(problems({ postalCode: '0131' })).toEqual(['postalCode']);
    expect(problems({ brandColor: 'azul' })).toEqual(['brandColor']);
  });

  it('o documento salvo não trava os outros campos, mesmo inválido', () => {
    const saved = toProfileValues(
      clinicProfile({ document: '11222333000100' }),
    );
    expect(profileSchema(saved).safeParse(saved).success).toBe(true);
  });

  it.each([
    ['abc', true],
    ['studio-2', true],
    ['ab', false],
    ['a'.repeat(41), false],
    ['-abc', false],
    ['abc-', false],
    ['a--b', false],
    ['Abc', false],
    ['clínica', false],
    ['a b c', false],
  ])('nome no link "%s": %s', (slug, ok) => {
    expect(isSlugFormat(slug)).toBe(ok);
  });
});

it('lista o que falta, e o endereço pede rua, cidade e UF', () => {
  expect(pendingItems(clinicProfile())).toEqual([]);
  expect(
    pendingItems(
      clinicProfile({ logo: null, document: null, phone: null, state: null }),
    ),
  ).toEqual(['logo', 'document', 'phone', 'address']);
});

import { describe, expect, it } from 'vitest';
import { SESSIONS } from '@/test/sessions';
import { clinicArticle, inClinic, initialsOf, toPerson } from './person';

describe('toPerson', () => {
  it('conta o papel sem supor o gênero', () => {
    const ana = toPerson(SESSIONS.ana);
    expect(ana.role).toBe('Dono(a) · também atende');
    expect(ana.accountLine).toBe('Dono(a) titular · Clínica Modelo');
    expect(ana.clinics.map(({ initials }) => initials)).toEqual(['CM', 'MJ']);
  });

  it('usa o papel da clínica ativa', () => {
    const { clinics } = SESSIONS.ana;
    const person = toPerson({
      ...SESSIONS.ana,
      clinics: [clinics[0], { ...clinics[1], role: 'RECEPTION' }],
      activeClinicId: clinics[1].id,
    });
    expect(person.profile).toBe('reception');
    expect(person.accountLine).toBe('Recepção · Clínica Modelo Jardins');
  });

  it('a equipe da plataforma não tem clínica', () => {
    const julia = toPerson(SESSIONS.julia);
    expect(julia.profile).toBe('supportAgent');
    expect(julia.entryLine).toBe('Júlia Ramos · Atendente');
    expect(['cinza', 'agua']).toContain(julia.color);
  });

  it('a cor é sempre a mesma para a mesma conta', () => {
    expect(toPerson(SESSIONS.ana).color).toBe(toPerson(SESSIONS.ana).color);
  });
});

it('as iniciais são do primeiro e do último nome', () => {
  expect(initialsOf('Maria Clara de Souza')).toBe('MS');
  expect(initialsOf('Ana')).toBe('A');
});

it('emoji e símbolos ficam fora das iniciais', () => {
  expect(initialsOf('Zoë D’Ávila 😀')).toBe('ZD');
  expect(initialsOf('😀 (Bia) & Élida')).toBe('BÉ');
  const [clinic] = SESSIONS.ana.clinics;
  const person = toPerson({
    ...SESSIONS.ana,
    clinics: [{ ...clinic, name: 'Clínica 💉 Ação & Cia' }],
  });
  expect(person.clinics[0].initials).toBe('AC');
});

it('o artigo só entra em nome que começa com "Clínica"', () => {
  expect(inClinic('Clínica Modelo')).toBe('na Clínica Modelo');
  expect(inClinic('Instituto Aurora')).toBe('em Instituto Aurora');
  expect(clinicArticle('Clínica Modelo')).toBe('a ');
  expect(clinicArticle('Instituto Aurora')).toBe('');
});

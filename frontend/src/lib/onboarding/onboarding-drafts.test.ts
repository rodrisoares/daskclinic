// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { onboardingView } from '@/test/onboarding';
import {
  attendingSeatsText,
  changedDays,
  costText,
  peopleErrors,
  rowErrorsOf,
  savedServices,
  seatsWith,
  serviceErrors,
  stepOf,
  toServiceInput,
  weekGroups,
  withNewType,
} from './onboarding-drafts';
import type { PersonRow, ServiceRow } from './onboarding-drafts';

const view = onboardingView();
const service = (changes: Partial<ServiceRow> = {}): ServiceRow => ({
  ...{ key: 'x', name: 'Limpeza', duration: '30', price: '10,00' },
  ...{ isOffered: true, showOnline: true },
  ...changes,
});
const person = (key: string, changes: Partial<PersonRow> = {}): PersonRow => ({
  ...{ key, name: key, email: `${key}@exemplo.com`, role: 'PROFESSIONAL' },
  ...changes,
});

it('o passo do endereço não passa do primeiro que falta', () => {
  expect(
    [null, '2', '9', '0', '-1', '1.5', 'x'].map((param) => stepOf(param, 4)),
  ).toEqual([4, 2, 4, 4, 4, 4, 4]);
});

describe('horários', () => {
  it('só os dias que mudaram vão para a API', () => {
    const late = [{ opensAt: '10:00', closesAt: '20:00' }];
    expect(
      changedDays(view.week, { 1: view.week[0].periods, 2: late, 5: [] }),
    ).toEqual([
      { weekday: 2, periods: late },
      { weekday: 5, periods: [] },
    ]);
  });

  it('os dias iguais e seguidos ficam juntos', () => {
    expect(weekGroups(view.week)).toEqual([
      { label: 'Seg a sex', hours: '08:00 às 18:00' },
      { label: 'Sáb e dom', hours: 'Fechado' },
    ]);
    const split = [
      { opensAt: '08:00', closesAt: '12:00' },
      { opensAt: '13:00', closesAt: '18:00' },
    ];
    expect(weekGroups([{ weekday: 7, periods: split }], '–')).toEqual([
      { label: 'Dom', hours: '08:00–12:00 e 13:00–18:00' },
    ]);
  });
});

describe('serviços', () => {
  const existing = {
    ...{ id: 's1', name: 'toxina BOTULINICA', durationMinutes: 45 },
    ...{ priceCents: 100, isActive: true, showOnline: true },
  };

  it('no começo, as sugestões do tipo vêm marcadas', () => {
    expect(
      savedServices(view, 'FACIAL_HARMONIZATION').map(
        ({ name, isOffered, price }) => [name, isOffered, price],
      ),
    ).toEqual([
      ['Avaliação facial', true, '150,00'],
      ['Toxina botulínica', true, '1.200,00'],
      ['Retorno', true, '0,00'],
    ]);
    expect(savedServices(view, null)).toEqual([]);
  });

  it('depois de salvos, as que faltam vêm desmarcadas e sem repetir', () => {
    expect(
      savedServices(
        { ...view, services: [existing] },
        'FACIAL_HARMONIZATION',
      ).map(({ name, isOffered }) => [name, isOffered]),
    ).toEqual([
      ['toxina BOTULINICA', true],
      ['Avaliação facial', false],
      ['Retorno', false],
    ]);
  });

  it('trocar o tipo leva o que é da pessoa e troca as sugestões', () => {
    const draft = [
      service({ key: 's1', id: 's1', name: 'Mudado' }),
      service({ key: 'retorno', suggestion: 'retorno' }),
      service({ key: 'meu', name: 'Meu' }),
    ];
    const next = savedServices({ ...view, services: [existing] }, 'BODY');
    expect(withNewType(next, draft).map(({ name }) => name)).toEqual([
      ...['Mudado', 'Drenagem linfática', 'Meu'],
    ]);
  });

  it('confere só o que vai para a API', () => {
    expect(
      serviceErrors([
        service({ key: 'a', name: ' ', duration: '', price: '' }),
        service({ key: 'b', duration: '4' }),
        service({ key: 'c', name: '', isOffered: false }),
        service({ key: 'd', id: 'd', name: '', isOffered: false }),
        service({ key: 'e' }),
      ]),
    ).toMatchObject({
      a: { name: 'Escreva o nome do serviço.', duration: 'Informe a duração.' },
      b: { duration: 'Use de 5 a 720 minutos.' },
      d: { name: 'Escreva o nome do serviço.' },
    });
    expect(serviceErrors([service({ isOffered: false, name: '' })])).toEqual(
      {},
    );
    expect(toServiceInput(service({ id: 's', suggestion: 'k' }))).toEqual({
      ...{ id: 's', name: 'Limpeza', durationMinutes: 30 },
      ...{ priceCents: 1000, isOffered: true },
    });
  });
});

describe('equipe e vagas', () => {
  it('a linha em branco não conta, e a pela metade tem aviso', () => {
    expect(
      peopleErrors([
        person('a', { name: '', email: ' ' }),
        person('b', { name: '' }),
        person('c', { email: '' }),
        person('d', { email: 'x' }),
        person('e'),
      ]),
    ).toEqual({
      b: { name: 'Digite o nome.' },
      c: { email: 'Digite o e-mail.' },
      d: { email: 'Digite um e-mail válido.' },
    });
  });

  it('os erros da API vão à linha certa', () => {
    expect(
      rowErrorsOf(
        {
          'services.1.priceCents': 'Caro',
          'services.1.name': 'Repetido',
          ...{ 'services.9.name': 'x', services: 'y' },
        },
        [{ key: 'a' }, { key: 'b' }],
        { priceCents: 'price' },
      ),
    ).toEqual({ b: { price: 'Caro', name: 'Repetido' } });
  });

  it('só convite de profissional ocupa vaga, na ordem da lista', () => {
    const seats = { ...view.seats, others: ['Rui'] };
    const attending = { ...view.attending, alsoAttends: false };
    const rows = [
      person('recepcao', { role: 'RECEPTION' }),
      person('a'),
      person('incompleta', { email: '' }),
      person('b'),
    ];
    const found = seatsWith({ seats, attending }, rows);
    expect([...found.lacking]).toEqual(['b']);
    expect(found).toMatchObject({ used: 1, needed: 3, isShort: true });
    expect(
      seatsWith({ seats: { ...seats, total: 0 }, attending }, []).isShort,
    ).toBe(false);
  });

  it('o custo de mais vagas, no teste e depois', () => {
    expect(costText(view.seats, 3).replace('\u00a0', ' ')).toBe(
      'Sem custo no teste. A 1ª fatura sai com as vagas do fim do teste: R$ 125,70 por mês.',
    );
    expect(costText({ ...view.seats, isTrial: false }, 3)).toMatch(
      /^O plano passa para R\$\s125,70 por mês\./,
    );
    expect(costText({ ...view.seats, monthlyCents: null }, 3)).toBe('');
  });

  it('diz como ficam as vagas de quem atende', () => {
    expect(attendingSeatsText(view.seats, true)).toEqual({
      title: 'Você escolheu 2 vagas no cadastro.',
      text: 'Se atender, você ocupa 1 e fica 1 livre para os profissionais. A recepção não ocupa vaga.',
    });
    expect(
      attendingSeatsText({ ...view.seats, total: 1, initial: 2 }, false),
    ).toMatchObject({ title: 'A clínica tem 1 vaga.' });
    expect(
      attendingSeatsText({ ...view.seats, others: ['Rui'] }, true).text,
    ).toContain('não fica nenhuma livre');
    expect(attendingSeatsText(view.seats, false).text).toContain(
      'ficam 2 livres',
    );
  });
});

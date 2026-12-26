// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { clinicHours } from '@/test/clinic-settings';
import {
  canAddBreak,
  draftedHours,
  EMPTY_HOURS_DRAFT,
  holidayProblem,
  hoursChanges,
  periodsProblem,
  recessProblem,
  weekdayOf,
  withBreak,
} from './clinic-hours';
import { joinPeriods } from '@/lib/professionals/schedule';

const day = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });

describe('os períodos do dia', () => {
  it('põe e tira o intervalo', () => {
    const split = withBreak([day('08:00', '18:00')]);
    expect(split).toEqual([day('08:00', '12:00'), day('13:00', '18:00')]);
    expect(joinPeriods(split, 1)).toEqual([day('08:00', '18:00')]);
  });

  it('o intervalo só cabe se o dia passa das 12:00 às 13:00', () => {
    expect(canAddBreak([day('08:00', '18:00')])).toBe(true);
    expect(canAddBreak([day('12:00', '18:00')])).toBe(false);
    expect(canAddBreak([day('08:00', '13:00')])).toBe(false);
    expect(canAddBreak([])).toBe(false);
  });

  it('acusa fim antes do início, hora vazia e períodos juntos', () => {
    expect(periodsProblem([])).toBe('');
    expect(periodsProblem([day('08:00', '18:00')])).toBe('');
    expect(periodsProblem([day('10:00', '10:00')])).toContain('depois');
    expect(periodsProblem([day('', '10:00')])).toContain('depois');
    expect(
      periodsProblem([day('08:00', '14:00'), day('13:00', '18:00')]),
    ).toContain('sobrepõem');
  });
});

describe('o que muda nos horários', () => {
  const saved = clinicHours({
    recesses: [
      { id: 'r1', startDate: '2026-12-20', endDate: '2027-01-03', name: 'Fim' },
    ],
  });

  it('sem mudança, não há nada a salvar', () => {
    const { rows, changes } = hoursChanges(saved, EMPTY_HOURS_DRAFT);
    expect({ rows, changes }).toEqual({ rows: [], changes: {} });
  });

  it('voltar ao que estava salvo também não é mudança', () => {
    const { rows } = hoursChanges(saved, {
      ...EMPTY_HOURS_DRAFT,
      week: { 1: [day('08:00', '18:00')] },
      nationalHolidays: { n1: true },
    });
    expect(rows).toEqual([]);
  });

  it('junta cada mudança numa linha e só o que mudou no envio', () => {
    const { rows, changes } = hoursChanges(saved, {
      week: { 6: [day('09:00', '13:00')] },
      nationalHolidays: { n2: false },
      localHolidays: [
        { id: 'x', date: '2027-07-09', name: 'Revolução', scope: 'STATE' },
      ],
      recesses: [
        { id: 'y', startDate: '2027-02-08', endDate: '2027-02-08', name: 'Um' },
      ],
      removedIds: ['l1', 'r1', 'x-nunca-salvo'],
    });
    expect(rows.map(({ label, from, to }) => [label, from, to])).toEqual([
      ['Sábado', 'Fechada', '09:00–13:00'],
      ['Confraternização Universal (01/01/2027)', 'Fecha', 'Abre'],
      ['Feriado: Revolução', '—', 'Fecha em 09/07/2027'],
      ['Feriado: Aniversário de São Paulo', 'Fecha em 25/01/2027', 'Removido'],
      ['Recesso: Um', '—', '08/02/2027'],
      ['Recesso: Fim', '20/12/2026 a 03/01/2027', '20/12/2026 a 24/12/2026'],
    ]);
    expect(changes).toEqual({
      week: [{ weekday: 6, periods: [day('09:00', '13:00')] }],
      nationalHolidays: [{ id: 'n2', isClosed: false }],
      addLocalHolidays: [
        { date: '2027-07-09', name: 'Revolução', scope: 'STATE' },
      ],
      addRecesses: [
        { startDate: '2027-02-08', endDate: '2027-02-08', name: 'Um' },
      ],
      removeClosureIds: ['l1', 'r1'],
    });
  });

  it('diz o dia que impede de salvar', () => {
    const { blocked } = hoursChanges(saved, {
      ...EMPTY_HOURS_DRAFT,
      week: { 2: [day('18:00', '08:00')] },
    });
    expect(blocked).toBe(
      'Corrija o horário de Terça: o fim precisa ser depois do início.',
    );
  });

  it('mostra os feriados novos na ordem da data', () => {
    const view = draftedHours(saved, {
      ...EMPTY_HOURS_DRAFT,
      localHolidays: [
        { id: 'x', date: '2027-01-02', name: 'Antes', scope: 'STATE' },
      ],
    });
    expect(view.localHolidays.map(({ id }) => id)).toEqual(['x', 'l1']);
  });
});

describe('as datas novas', () => {
  const today = '2026-12-25';

  it('hoje vale, ontem não', () => {
    expect(holidayProblem({ date: today, name: 'A' }, today, [])).toBe('');
    expect(
      holidayProblem({ date: '2026-12-24', name: 'A' }, today, []),
    ).toContain('hoje em diante');
    expect(holidayProblem({ date: today, name: ' ' }, today, [])).toContain(
      'Preencha',
    );
  });

  it('o recesso pode ter um dia só, e não termina antes de começar', () => {
    const problem = (startDate: string, endDate: string) =>
      recessProblem({ startDate, endDate }, today, []);
    expect(problem(today, today)).toBe('');
    expect(problem(today, '')).toContain('Preencha');
    expect(problem('2027-01-02', '2027-01-01')).toContain('mesmo dia');
    expect(problem('2026-12-24', '2027-01-01')).toContain('hoje em diante');
  });

  it('um dia só tem um feriado, e dois recessos não se cruzam', () => {
    expect(
      holidayProblem({ date: today, name: 'A' }, today, [{ date: today }]),
    ).toBe('Já há um feriado nesse dia.');
    const taken = [{ startDate: '2027-01-10', endDate: '2027-01-15' }];
    const problem = (startDate: string, endDate: string) =>
      recessProblem({ startDate, endDate }, today, taken);
    expect(problem('2027-01-15', '2027-01-20')).toContain('Já há');
    expect(problem('2027-01-01', '2027-01-30')).toContain('Já há');
    expect(problem('2027-01-16', '2027-01-20')).toBe('');
  });

  it('o dia da semana não depende do fuso do aparelho', () => {
    expect(weekdayOf('2026-12-25')).toBe('sex');
    expect(weekdayOf('2026-12-27')).toBe('dom');
  });
});

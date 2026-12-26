// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  ana,
  CLINIC_WEEK,
  EMPTY_WEEK,
  professional,
  professionalsView,
} from '@/test/professionals';
import {
  EMPTY_PROFESSIONAL_DRAFT,
  professionalDraft,
} from './professional-draft';
import type { ProfessionalDraft } from './professional-draft';
import {
  avatarColor,
  colorOptions,
  professionalInitials,
  shortName,
} from './professional-texts';
import {
  clinicWeekText,
  cutPeriods,
  dayTimesProblem,
  defaultDay,
  hoursText,
  scheduleCuts,
  scheduleProblem,
  scheduleSummary,
  scheduleText,
  toDayTimes,
  toPeriods,
} from './schedule';

const at = (opensAt: string, closesAt: string) => ({ opensAt, closesAt });
const OPEN = [at('08:00', '19:00')];
const SPLIT = [at('08:00', '12:00'), at('13:00', '17:00')];

describe('grade', () => {
  it('escreve a grade e o horário da clínica', () => {
    const { week } = professional();
    expect(scheduleText(week)).toBe(
      'Seg a sex, 08:00–17:00, almoço 12:00–13:00',
    );
    expect(scheduleSummary(week)).toBe('seg–sex 08:00–12:00, 13:00–17:00');
    expect(scheduleText(EMPTY_WEEK)).toBe('Sem horários ainda');
    expect(scheduleSummary(EMPTY_WEEK)).toBe('sem horários');
    expect(clinicWeekText(CLINIC_WEEK)).toBe(
      'seg a sex, das 08:00 às 19:00; sáb, das 08:00 às 13:00; dom, fechada',
    );
  });

  it('acusa o período invertido, sobreposto e fora da clínica', () => {
    expect(scheduleProblem(SPLIT, OPEN)).toBe('');
    expect(scheduleProblem([at('10:00', '09:00')], OPEN)).toBe(
      'O fim precisa ser depois do início.',
    );
    expect(
      scheduleProblem([at('08:00', '12:00'), at('11:00', '14:00')], OPEN),
    ).toBe('Os períodos se sobrepõem.');
    expect(scheduleProblem([at('07:00', '12:00')], OPEN)).toBe(
      'Fora do horário da clínica (08:00–19:00).',
    );
    expect(scheduleProblem(SPLIT, [])).toBe(
      'A clínica está fechada neste dia.',
    );
  });

  it('o dia novo é o comum, ou o da clínica quando ele não cabe', () => {
    expect(defaultDay(OPEN)).toEqual(SPLIT);
    expect(defaultDay([at('08:00', '13:00')])).toEqual([at('08:00', '13:00')]);
  });

  it('corta a grade no horário novo e lista quem perde', () => {
    expect(
      cutPeriods(SPLIT, [at('09:00', '11:00'), at('11:30', '15:00')]),
    ).toEqual([
      at('09:00', '11:00'),
      at('11:30', '12:00'),
      at('13:00', '15:00'),
    ]);
    const person = professional();
    const schedules = [
      {
        professionalId: person.id,
        displayName: person.displayName,
        week: person.week,
      },
      { professionalId: 'x', displayName: 'X', week: EMPTY_WEEK },
    ];
    const week = CLINIC_WEEK.map((day) =>
      day.weekday === 1 ? { ...day, periods: [] } : day,
    );
    expect(scheduleCuts(schedules, CLINIC_WEEK)).toEqual([]);
    const [cut, ...others] = scheduleCuts(schedules, week);
    expect(others).toEqual([]);
    expect(cut.days).toHaveLength(1);
    expect(cut.days[0]).toMatchObject({
      from: '08:00–12:00 e 13:00–17:00',
      to: 'Não atende',
    });
  });

  it('a tabela vai e volta, com um ou dois intervalos', () => {
    const three = [
      at('08:00', '10:00'),
      at('10:30', '12:00'),
      at('13:00', '17:00'),
    ];
    for (const periods of [[], [at('08:00', '12:00')], SPLIT, three]) {
      expect(toPeriods(toDayTimes(periods))).toEqual(periods);
    }
    expect(hoursText(SPLIT)).toBe('8 h por dia');
    expect(hoursText([at('08:00', '08:30')])).toBe('30 min por dia');
    expect(hoursText([at('08:00', '15:30')])).toBe('7 h 30 min por dia');
  });

  it('confere o intervalo da tabela', () => {
    const day = toDayTimes(SPLIT);
    const pause = (from: string, to: string) =>
      dayTimesProblem({ ...day, breaks: [{ from, to }] }, OPEN);
    expect(pause('12:00', '13:00')).toBe('');
    expect(pause('', '')).toBe('');
    expect(pause('12:00', '')).toMatch(/^Preencha o início e o fim/);
    expect(pause('13:00', '12:00')).toMatch(/^O fim do intervalo/);
    expect(pause('08:00', '09:00')).toMatch(/^O intervalo precisa ficar entre/);
    expect(dayTimesProblem({ ...day, start: '' }, OPEN)).toBe(
      'O fim precisa ser depois do início.',
    );
    expect(dayTimesProblem({ ...day, on: false, start: '' }, [])).toBe('');
  });
});

describe('textos', () => {
  it('tira o título das iniciais e encurta o nome', () => {
    expect(professionalInitials('Dra. Carla Souza')).toBe('CS');
    expect(shortName('Dra. Carla Souza')).toBe('Dra. Carla');
    expect(shortName('Carla Souza')).toBe('Carla');
    expect(avatarColor('#1976D2')).toBe('azul');
  });

  it('diz de quem é cada cor', () => {
    const { professionals } = professionalsView();
    const options = colorOptions(professionals, professionals[1]);
    expect(options).toHaveLength(6);
    expect(options.find(({ hex }) => hex === '#D6457A')?.usedBy).toEqual([
      'Dra. Ana',
    ]);
    expect(options.find(({ hex }) => hex === '#1976D2')?.usedBy).toEqual([]);
  });
});

describe('o que muda num profissional', () => {
  const run = (changes: Partial<ProfessionalDraft>, saved = professional()) =>
    professionalDraft(professionalsView(), saved, {
      ...EMPTY_PROFESSIONAL_DRAFT,
      ...changes,
    });

  it('sem mexer, nada muda', () => {
    expect(run({})).toMatchObject({
      rows: [],
      changes: {},
      effects: [],
      blocked: '',
      serviceCount: 2,
    });
    expect(
      run({ fields: { displayName: ' Dra.  Carla Souza ' } }).rows,
    ).toEqual([]);
  });

  it('manda só os campos, os dias e os serviços mudados', () => {
    const { changes, rows, serviceCount } = run({
      fields: {
        council: ' CRBM  1 ',
        specialty: '',
        color: '#D6457A',
        showOnline: false,
      },
      week: { 6: [at('08:00', '12:00')] },
      services: { limpeza: false },
    });
    expect(changes).toEqual({
      council: 'CRBM 1',
      specialty: null,
      color: '#D6457A',
      showOnline: false,
      week: [{ weekday: 6, periods: [at('08:00', '12:00')] }],
      removeServiceIds: ['limpeza'],
    });
    expect(serviceCount).toBe(1);
    expect(rows).toHaveLength(6);
  });

  it('marcar e desmarcar de volta não é mudança', () => {
    expect(run({ services: { limpeza: true } }).rows).toEqual([]);
    expect(run({ services: { limpeza: true } }, ana()).changes).toEqual({
      addServiceIds: ['limpeza'],
    });
  });

  it('segura o salvar com o nome vazio ou a grade errada', () => {
    expect(run({ fields: { displayName: ' ' } }).blocked).toBe(
      'Nome de exibição: escreva o nome de exibição.',
    );
    expect(run({ week: { 7: [at('08:00', '12:00')] } }).blocked).toMatch(
      /^Corrija a grade \(domingo: .*fechada neste dia\)$/i,
    );
    expect(run({ fields: { council: 'x'.repeat(41) } }).errors.council).toBe(
      'Use até 40 letras.',
    );
  });
});

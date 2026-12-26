import type { Period } from '@/lib/clinic-settings/clinic-settings-api';
import { dayName, samePeriods } from '@/lib/clinic-settings/clinic-hours';
import type { SettingsChange } from '@/lib/clinic-settings/settings-change';
import { colorName, countText } from '@/lib/services/service-texts';
import type {
  Professional,
  ProfessionalChanges,
  ProfessionalsView,
} from './professionals-api';
import { scheduleProblem, scheduleSummary } from './schedule';

export const MAX_DISPLAY_NAME = 120;
export const MAX_SPECIALTY = 80;
export const MAX_COUNCIL = 40;

export interface ProfessionalFields {
  displayName: string;
  specialty: string;
  council: string;
  color: string;
  showOnline: boolean;
}

/** Só o que a pessoa mudou: o que outra aba salvar aparece no resto. */
export interface ProfessionalDraft {
  fields: Partial<ProfessionalFields>;
  /** Por dia da semana. */
  week: Record<number, Period[]>;
  /** Marcado ou desmarcado, por serviço. */
  services: Record<string, boolean>;
}

export const EMPTY_PROFESSIONAL_DRAFT: ProfessionalDraft = {
  fields: {},
  week: {},
  services: {},
};

export const toFieldValues = (saved: Professional): ProfessionalFields => ({
  displayName: saved.displayName,
  specialty: saved.specialty ?? '',
  council: saved.council ?? '',
  color: saved.color,
  showOnline: saved.showOnline,
});

/** Como a API guarda um texto: sem espaços sobrando. */
export const cleanName = (text: string) => text.trim().replace(/\s+/g, ' ');

const tooLong = (max: number) => `Use até ${max} letras.`;

/** Os erros dos campos de texto do perfil. */
export function profileErrors({
  displayName,
  specialty,
  council,
}: Pick<ProfessionalFields, 'displayName' | 'specialty' | 'council'>) {
  const name = cleanName(displayName);
  return {
    displayName:
      name === ''
        ? 'Escreva o nome de exibição.'
        : name.length > MAX_DISPLAY_NAME
          ? tooLong(MAX_DISPLAY_NAME)
          : '',
    specialty:
      cleanName(specialty).length > MAX_SPECIALTY ? tooLong(MAX_SPECIALTY) : '',
    council:
      cleanName(council).length > MAX_COUNCIL ? tooLong(MAX_COUNCIL) : '',
  };
}

const LABELS: Record<keyof ProfessionalFields, string> = {
  displayName: 'Nome de exibição',
  specialty: 'Especialidade',
  council: 'Registro no conselho',
  color: 'Cor na agenda',
  showOnline: 'Aparece no link',
};
const TEXTS = ['displayName', 'specialty', 'council'] as const;

const servicesText = (count: number) => countText(count, 'serviço', 'serviços');

/** O que está na tela, o que muda e o que acontece depois. */
export function professionalDraft(
  view: ProfessionalsView,
  saved: Professional,
  draft: ProfessionalDraft,
) {
  const before = toFieldValues(saved);
  const fields = { ...before, ...draft.fields };
  const errors = profileErrors(fields);
  const rows: SettingsChange[] = [];
  const changes: ProfessionalChanges = {};

  for (const field of TEXTS) {
    const next = cleanName(fields[field]);
    if (next === cleanName(before[field])) continue;
    rows.push({
      label: LABELS[field],
      from: before[field] || '(vazio)',
      to: next || '(vazio)',
    });
    if (field === 'displayName') changes.displayName = next;
    else changes[field] = next || null;
  }

  const clinicDay = (weekday: number) => view.clinicWeek[weekday - 1].periods;
  const week = saved.week.map((day) => ({
    ...day,
    periods: draft.week[day.weekday] ?? day.periods,
  }));
  const changedDays = week.filter(
    ({ periods }, index) => !samePeriods(periods, saved.week[index].periods),
  );
  if (changedDays.length > 0) {
    changes.week = changedDays;
    rows.push({
      label: 'Grade de horários',
      from: scheduleSummary(saved.week),
      to: scheduleSummary(week),
    });
  }

  const performs = (id: string) =>
    draft.services[id] ?? saved.serviceIds.includes(id);
  // Os inativos não aparecem: ficam como estão, e não entram na conta.
  const active = view.services.filter(({ isActive }) => isActive);
  const had = active.filter(({ id }) => saved.serviceIds.includes(id));
  const has = active.filter(({ id }) => performs(id));
  const added = has.filter((service) => !had.includes(service));
  const removed = had.filter((service) => !has.includes(service));
  if (added.length + removed.length > 0) {
    if (added.length > 0) changes.addServiceIds = added.map(({ id }) => id);
    if (removed.length > 0) {
      changes.removeServiceIds = removed.map(({ id }) => id);
    }
    rows.push({
      label: 'Serviços que realiza',
      from: servicesText(had.length),
      to: [
        servicesText(has.length),
        ...(added.length > 0
          ? [added.map(({ name }) => `+${name}`).join(', ')]
          : []),
        ...(removed.length > 0
          ? [`sem ${removed.map(({ name }) => name).join(', ')}`]
          : []),
      ].join(' · '),
    });
  }
  if (fields.color !== before.color) {
    changes.color = fields.color;
    rows.push({
      label: LABELS.color,
      from: colorName(before.color),
      to: colorName(fields.color),
    });
  }
  if (fields.showOnline !== before.showOnline) {
    changes.showOnline = fields.showOnline;
    const text = (on: boolean) => (on ? 'Sim' : 'Não');
    rows.push({
      label: LABELS.showOnline,
      from: text(before.showOnline),
      to: text(fields.showOnline),
    });
  }

  const effects = [
    changes.week && 'A agenda passa a oferecer só os horários da grade nova.',
    added.length + removed.length > 0 &&
      'Só dá para agendar nos serviços marcados. Agendamentos já marcados continuam.',
    removed.length > 0 &&
      'O preço, a duração e o protocolo próprios do que saiu ficam guardados e voltam se você marcar de novo.',
    changes.showOnline !== undefined &&
      (changes.showOnline
        ? 'Passa a aparecer no link público.'
        : 'Sai do link público na hora; quem já marcou continua marcado.'),
    changes.color && 'A agenda de toda a equipe passa a mostrar a cor nova.',
    TEXTS.some((field) => changes[field] !== undefined) &&
      'O perfil novo aparece no link e nos próximos termos assinados; os já assinados não mudam.',
  ].filter((effect): effect is string => Boolean(effect));

  const wrong = week.find(({ weekday, periods }) =>
    scheduleProblem(periods, clinicDay(weekday)),
  );
  const fieldError = TEXTS.find((field) => errors[field]);
  return {
    fields,
    errors,
    week,
    changedDays: new Set(changedDays.map(({ weekday }) => weekday)),
    performs,
    serviceCount: has.length,
    rows,
    changes,
    effects,
    /** O que impede de salvar, ou vazio. */
    blocked: fieldError
      ? `${LABELS[fieldError]}: ${errors[fieldError].toLowerCase()}`
      : wrong
        ? `Corrija a grade (${dayName(wrong.weekday)}: ${scheduleProblem(wrong.periods, clinicDay(wrong.weekday)).toLowerCase()})`.replace(
            /\.\)$/,
            ')',
          )
        : '',
  };
}

import { z } from 'zod';
import type { SettingsChange } from '@/lib/clinic-settings/settings-change';
import { formatMoney } from '@/lib/format/format';
import { money, optionalText, requiredText } from '@/lib/forms/schemas';
import type { performersDraft } from './performers';
import { stepsText } from './protocol';
import {
  colorName,
  CONSULTATION_KINDS,
  countText,
  KINDS,
  SERVICE_COLORS,
  usageText,
} from './service-texts';
import type {
  ConsultationKind,
  ServiceCategory,
  ServiceChanges,
  ServiceFields,
  ServiceKind,
  ServiceView,
} from './services-api';

const MAX_PRICE = 99_999_99;

/** O que a tela guarda. Os números ficam em texto, como foram digitados. */
export interface ServiceValues {
  kind: ServiceKind;
  /** Fica guardada também no procedimento, para quem vai e volta. */
  consultationKind: ConsultationKind;
  name: string;
  categoryId: string;
  durationMinutes: string;
  priceCents: number | null;
  color: string;
  isActive: boolean;
  prepMinutes: string;
  waitStartMinutes: string;
  waitDurationMinutes: string;
  showOnline: boolean;
  showPriceOnline: boolean;
  returnAfterDays: string;
  suggestedSessions: string;
  preInstructions: string;
  postInstructions: string;
}

/** Um serviço que ainda não existe, na primeira categoria. */
export const newValues = (categoryId: string): ServiceValues => ({
  kind: 'PROCEDURE',
  consultationKind: 'EVALUATION',
  name: '',
  categoryId,
  durationMinutes: '60',
  priceCents: null,
  color: SERVICE_COLORS[0].hex,
  isActive: true,
  prepMinutes: '0',
  waitStartMinutes: '',
  waitDurationMinutes: '',
  showOnline: false,
  showPriceOnline: true,
  returnAfterDays: '',
  suggestedSessions: '',
  preInstructions: '',
  postInstructions: '',
});

const numberText = (value: number | null) => String(value ?? '');

export const toValues = (service: ServiceView): ServiceValues => ({
  kind: service.kind,
  consultationKind: service.consultationKind ?? 'EVALUATION',
  name: service.name,
  categoryId: service.categoryId,
  durationMinutes: String(service.durationMinutes),
  priceCents: service.priceCents,
  color: service.color,
  isActive: service.isActive,
  prepMinutes: String(service.prepMinutes),
  waitStartMinutes: numberText(service.waitStartMinutes),
  waitDurationMinutes: numberText(service.waitDurationMinutes),
  showOnline: service.showOnline,
  showPriceOnline: service.showPriceOnline,
  returnAfterDays: numberText(service.returnAfterDays),
  suggestedSessions: numberText(service.suggestedSessions),
  preInstructions: service.preInstructions ?? '',
  postInstructions: service.postInstructions ?? '',
});

const inRange = (min: number, max: number, unit: string) => {
  const message = `Use de ${min} a ${max} ${unit}.`;
  return z
    .string()
    .refine(
      (text) => text === '' || (Number(text) >= min && Number(text) <= max),
      message,
    );
};

const isReturn = ({
  kind,
  consultationKind,
}: Pick<ServiceValues, 'kind' | 'consultationKind'>) =>
  kind === 'CONSULTATION' && consultationKind === 'RETURN';

/** Só confere. O que vai para a API sai do `serviceDraft()`. */
export const serviceSchema = z
  .object({
    kind: z.enum(['PROCEDURE', 'CONSULTATION']),
    consultationKind: z.enum(['EVALUATION', 'RETURN', 'OTHER']),
    name: requiredText('Escreva o nome do serviço.', 120),
    categoryId: z.string().min(1, 'Escolha a categoria.'),
    durationMinutes: inRange(5, 720, 'minutos').refine(
      (text) => text !== '',
      'Informe a duração.',
    ),
    priceCents: money(),
    color: z.string(),
    isActive: z.boolean(),
    prepMinutes: inRange(0, 240, 'minutos'),
    waitStartMinutes: inRange(1, 719, 'minutos'),
    waitDurationMinutes: inRange(1, 719, 'minutos'),
    showOnline: z.boolean(),
    showPriceOnline: z.boolean(),
    returnAfterDays: inRange(1, 730, 'dias'),
    suggestedSessions: inRange(1, 100, 'sessões'),
    preInstructions: optionalText(2000),
    postInstructions: optionalText(2000),
  })
  .superRefine((values, context) => {
    const issue = (path: keyof ServiceValues, message: string) =>
      context.addIssue({ code: 'custom', path: [path], message });
    const { waitStartMinutes: start, waitDurationMinutes: wait } = values;
    if (start !== '' && wait === '') {
      issue('waitDurationMinutes', 'Informe quanto a espera dura.');
    } else if (start === '' && wait !== '') {
      issue('waitStartMinutes', 'Informe em que minuto a espera começa.');
    } else if (
      start !== '' &&
      Number(start) + Number(wait) > Number(values.durationMinutes)
    ) {
      issue(
        'waitDurationMinutes',
        `A espera precisa caber nos ${Number(values.durationMinutes)} min do atendimento.`,
      );
    }
    if (values.priceCents === null && !isReturn(values)) {
      issue('priceCents', 'Informe o preço padrão.');
    }
    if (values.priceCents !== null && values.priceCents > MAX_PRICE) {
      issue('priceCents', `O valor vai até ${formatMoney(MAX_PRICE)}.`);
    }
  });

/** O básico que falta para salvar, ou vazio. Vai na barra. */
export function missingText(values: ServiceValues): string {
  if (values.name.trim() === '') return 'Dê um nome ao serviço para salvar.';
  if (!Number(values.durationMinutes)) return 'Informe a duração para salvar.';
  if (values.priceCents === null && !isReturn(values)) {
    return 'Informe o preço padrão para salvar.';
  }
  return '';
}

/** O que a tela tem agora, como a API guarda. */
export function toFields(values: ServiceValues): ServiceFields {
  const text = (value: string) => value.trim() || null;
  const number = (value: string) => (value === '' ? null : Number(value));
  return {
    kind: values.kind,
    consultationKind:
      values.kind === 'CONSULTATION' ? values.consultationKind : null,
    name: values.name.trim().replace(/\s+/g, ' '),
    categoryId: values.categoryId,
    durationMinutes: Number(values.durationMinutes),
    priceCents: values.priceCents ?? 0,
    color: values.color,
    isActive: values.isActive,
    prepMinutes: Number(values.prepMinutes),
    waitStartMinutes: number(values.waitStartMinutes),
    waitDurationMinutes: number(values.waitDurationMinutes),
    showOnline: values.showOnline,
    showPriceOnline: values.showPriceOnline,
    returnAfterDays: number(values.returnAfterDays),
    suggestedSessions: number(values.suggestedSessions),
    preInstructions: text(values.preInstructions),
    postInstructions: text(values.postInstructions),
  };
}

const LABELS: Record<keyof ServiceFields, string> = {
  kind: 'Tipo',
  consultationKind: 'Tipo de consulta',
  name: 'Nome',
  categoryId: 'Categoria',
  durationMinutes: 'Duração padrão',
  priceCents: 'Preço padrão',
  color: 'Cor na agenda',
  isActive: 'Ativo',
  prepMinutes: 'Preparo depois',
  waitStartMinutes: 'Início da espera',
  waitDurationMinutes: 'Duração da espera',
  showOnline: 'Aparece no link',
  showPriceOnline: 'Preço no link',
  returnAfterDays: 'Prazo de retorno',
  suggestedSessions: 'Sessões sugeridas',
  preInstructions: 'Orientações de antes',
  postInstructions: 'Orientações de depois',
};
const FIELDS = Object.keys(LABELS) as (keyof ServiceFields)[];
const MINUTES = new Set<keyof ServiceFields>([
  'durationMinutes',
  'prepMinutes',
  'waitStartMinutes',
  'waitDurationMinutes',
]);

function shown(
  field: keyof ServiceFields,
  fields: ServiceFields,
  categories: ServiceCategory[],
): string {
  const value = fields[field];
  if (value === null || value === '') return '(vazio)';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (field === 'kind') return KINDS[fields.kind];
  if (field === 'consultationKind') {
    return CONSULTATION_KINDS[value as ConsultationKind];
  }
  if (field === 'categoryId') {
    return categories.find(({ id }) => id === value)?.name ?? '(vazio)';
  }
  if (field === 'priceCents') return formatMoney(fields.priceCents);
  if (field === 'color') return colorName(fields.color);
  if (field === 'returnAfterDays') {
    return countText(Number(value), 'dia', 'dias');
  }
  return MINUTES.has(field) ? `${value} min` : String(value);
}

export interface ServiceDraft {
  /** Só o que mudou, para a API. */
  changes: ServiceChanges;
  /** As linhas do "o que muda". */
  rows: SettingsChange[];
  /** O que acontece depois de salvar. */
  effects: string[];
}

function diff(
  before: ServiceFields,
  after: ServiceFields,
  categories: ServiceCategory[],
) {
  const changed = FIELDS.filter((field) => before[field] !== after[field]);
  const rows = changed
    // Virar procedimento já diz que não há mais tipo de consulta.
    .filter(
      (field) =>
        field !== 'consultationKind' || after.consultationKind !== null,
    )
    .map((field) => ({
      label: LABELS[field],
      from: shown(field, before, categories),
      to: shown(field, after, categories),
    }));
  return { changed, rows };
}

type People = ReturnType<typeof performersDraft>;

/** Até que minuto vai a espera, ou zero. */
export const waitEnd = ({
  waitStartMinutes: start,
  waitDurationMinutes: wait,
}: ServiceValues): number =>
  start === '' || wait === '' ? 0 : Number(start) + Number(wait);

/** A diferença entre o serviço salvo e o que está na tela. */
export function serviceDraft(
  saved: ServiceView,
  values: ServiceValues,
  categories: ServiceCategory[],
  people: People,
): ServiceDraft {
  const after = toFields(values);
  // O nome antigo pode ter espaços que hoje seriam tirados: mexer noutro campo não o muda.
  if (values.name === saved.name) after.name = saved.name;
  const { changed, rows } = diff(saved, after, categories);
  const has = (...fields: (keyof ServiceFields)[]) =>
    fields.some((field) => changed.includes(field));
  const steps = saved.protocol?.steps.length ?? 0;

  const effects: string[] = [];
  if (has('priceCents') || people.pricesChanged) {
    effects.push(
      'O preço novo vale para os próximos agendamentos, cobranças e orçamentos. O que já foi cobrado ou orçado não muda.',
    );
  }
  if (has('durationMinutes', 'prepMinutes') || people.durationsChanged) {
    effects.push(
      'Os agendamentos já marcados mantêm a duração antiga; os próximos usam a nova.',
    );
  }
  if (people.peopleChanged) {
    effects.push(
      'Só dá para agendar com quem está marcado. Agendamentos já marcados continuam.',
    );
    if (
      people.people.some(
        ({ person, values }) => person.performs && !values.performs,
      )
    ) {
      effects.push(
        'O preço, a duração e o protocolo próprios de quem saiu ficam guardados e voltam se você marcar de novo.',
      );
    }
  }
  if (has('isActive')) {
    const { futureAppointments, soldPackages } = saved.usage;
    effects.push(
      after.isActive
        ? 'O serviço volta aos novos agendamentos e orçamentos.'
        : `O serviço sai dos novos agendamentos, do link e dos orçamentos novos.${futureAppointments + soldPackages > 0 ? ` ${usageText(saved.usage)}` : ''}`,
    );
  }
  if (has('showOnline') && (after.showOnline || after.isActive)) {
    effects.push(
      after.showOnline
        ? 'O serviço passa a aparecer no link público.'
        : 'O serviço sai do link público. Quem já marcou continua marcado.',
    );
  }
  if (has('kind') && steps > 0) {
    effects.push(
      after.kind === 'CONSULTATION'
        ? 'Consulta não tem protocolo: os passos ficam guardados, escondidos, e voltam se o tipo voltar a Procedimento.'
        : `O protocolo guardado volta a aparecer, com ${stepsText(steps)}.`,
    );
  }
  const changes: ServiceChanges = Object.fromEntries(
    changed.map((field) => [field, after[field]]),
  );
  if (people.changes.length > 0) changes.professionals = people.changes;
  return { changes, rows: [...rows, ...people.rows], effects };
}

/** O que muda ao criar: só o que é diferente de como a tela abre. */
export function newServiceDraft(
  values: ServiceValues,
  stepCount: number,
  categories: ServiceCategory[],
  people: People,
): Omit<ServiceDraft, 'changes'> {
  const start = newValues(categories[0]?.id ?? '');
  const after = toFields(values);
  // O preço nasce vazio: até o R$ 0,00 aparece como escolha.
  const before = { ...toFields(start), priceCents: -1 };
  const rows = diff(before, after, categories).rows.map((row) =>
    row.label === LABELS.priceCents ? { ...row, from: '(vazio)' } : row,
  );
  if (people.performing.length > 0) {
    rows.push({
      label: 'Quem realiza',
      from: '(ninguém)',
      to: people.performing
        .map(({ person, values: own }) => {
          const terms = [
            own.priceCents !== null && formatMoney(own.priceCents),
            own.durationMinutes !== '' && `${own.durationMinutes} min`,
          ].filter(Boolean);
          return `${person.displayName}${terms.length > 0 ? ` (${terms.join(', ')})` : ''}`;
        })
        .join(', '),
    });
  }
  if (values.kind === 'PROCEDURE' && stepCount > 0) {
    rows.push({
      label: 'Protocolo',
      from: '(vazio)',
      to: stepsText(stepCount),
    });
  }
  return {
    rows,
    effects: [
      ...(after.showOnline
        ? ['O serviço passa a aparecer no link público.']
        : []),
      after.isActive
        ? 'O serviço entra no catálogo.'
        : 'O serviço entra no catálogo como inativo.',
    ],
  };
}

/** Um pedaço da barra "Como fica na agenda". */
export interface AgendaPart {
  minutes: number;
  label: string;
  tone: 'service' | 'wait' | 'prep';
}

/** A barra e a frase do tempo que a agenda reserva. */
export function agendaTime(
  values: Pick<
    ServiceValues,
    | 'durationMinutes'
    | 'prepMinutes'
    | 'waitStartMinutes'
    | 'waitDurationMinutes'
  >,
): { parts: AgendaPart[]; text: string } {
  const duration = Number(values.durationMinutes);
  const prep = Number(values.prepMinutes);
  const start = Number(values.waitStartMinutes);
  const wait = Number(values.waitDurationMinutes);
  const hasWait = start > 0 && wait > 0 && start + wait <= duration;
  const service = 'service' as const;
  const parts: AgendaPart[] = hasWait
    ? [
        { minutes: start, label: 'Atendimento', tone: service },
        { minutes: wait, label: 'Espera · livre', tone: 'wait' },
        { minutes: duration - start - wait, label: '', tone: service },
      ]
    : [
        {
          minutes: duration || 1,
          label: `${duration} min de atendimento`,
          tone: service,
        },
      ];
  if (prep > 0) parts.push({ minutes: prep, label: 'Preparo', tone: 'prep' });
  const detail = prep
    ? ` (${duration} de atendimento e ${prep} de preparo)`
    : '';
  const free = hasWait
    ? ` Do minuto ${start} ao ${start + wait}, a profissional fica livre para outro atendimento.`
    : '';
  return {
    parts: parts.filter(({ minutes }) => minutes > 0),
    text: `A agenda reserva ${duration + prep} min${detail}.${free}`,
  };
}

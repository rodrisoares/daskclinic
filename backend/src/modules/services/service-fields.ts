import type { Prisma } from '@prisma/client';
import { fieldError } from '../../common/errors/field-error';
import type { UpdateServiceDto } from './services.dto';

/** O que a pessoa grava num serviço, fora o protocolo. */
export const SERVICE_FIELDS = {
  ...{ name: true, categoryId: true, kind: true, consultationKind: true },
  ...{ durationMinutes: true, priceCents: true, color: true },
  ...{ prepMinutes: true, waitStartMinutes: true, waitDurationMinutes: true },
  ...{ showOnline: true, showPriceOnline: true },
  ...{ returnAfterDays: true, suggestedSessions: true },
  ...{ preInstructions: true, postInstructions: true, isActive: true },
} as const;
export type ServiceField = keyof typeof SERVICE_FIELDS;
export type ServiceFields = Prisma.ServiceGetPayload<{
  select: typeof SERVICE_FIELDS;
}>;

const FIELD_NAMES = Object.keys(SERVICE_FIELDS) as ServiceField[];

/** O que pode ficar vazio num serviço novo. */
const EMPTY = {
  ...{ consultationKind: null, waitStartMinutes: null },
  ...{ waitDurationMinutes: null, returnAfterDays: null },
  ...{ suggestedSessions: null, preInstructions: null },
  postInstructions: null,
};

/**
 * O serviço como fica depois da gravação, já conferido no que depende de mais
 * de um campo. Sem o `current`, é um serviço novo, e o DTO já exigiu o resto.
 */
export function nextFields(
  body: UpdateServiceDto,
  current?: ServiceFields,
): ServiceFields {
  const base: Partial<ServiceFields> = current ?? EMPTY;
  const next = Object.fromEntries(
    FIELD_NAMES.map((field) => [
      field,
      body[field] === undefined ? base[field] : body[field],
    ]),
  ) as ServiceFields;
  if (next.kind === 'PROCEDURE') {
    if (body.consultationKind) {
      throw fieldError(
        'consultationKind',
        'Só uma consulta tem o tipo da consulta.',
      );
    }
    next.consultationKind = null;
  } else if (!next.consultationKind) {
    throw fieldError('consultationKind', 'Escolha o tipo da consulta.');
  }
  assertWait(next);
  // Um inativo nunca fica no link.
  next.showOnline &&= next.isActive;
  return next;
}

export type Wait = Pick<
  ServiceFields,
  'waitStartMinutes' | 'waitDurationMinutes'
>;
export const WAIT_MESSAGE = 'A espera precisa caber na duração do atendimento.';

/** A espera cabe na duração. Sem uma das duas, não há o que conferir. */
export const fitsWait = (
  { waitStartMinutes: start, waitDurationMinutes: wait }: Wait,
  durationMinutes: number | null,
): boolean =>
  start === null ||
  wait === null ||
  durationMinutes === null ||
  start + wait <= durationMinutes;

function assertWait({
  durationMinutes,
  waitStartMinutes: start,
  waitDurationMinutes: wait,
}: ServiceFields): void {
  if (start === null && wait === null) return;
  if (start === null || wait === null) {
    throw fieldError(
      'waitDurationMinutes',
      'Informe o começo e a duração da espera.',
    );
  }
  if (start + wait > durationMinutes) {
    throw fieldError('waitDurationMinutes', WAIT_MESSAGE);
  }
}

/** Os campos com um valor diferente do de antes. */
export const changedFields = (
  before: ServiceFields,
  after: ServiceFields,
): ServiceField[] =>
  FIELD_NAMES.filter((field) => before[field] !== after[field]);

/** Os campos preenchidos de um serviço novo. */
export const filledFields = (fields: ServiceFields): ServiceField[] =>
  FIELD_NAMES.filter((field) => fields[field] !== null);

export const only = (
  fields: ServiceFields,
  names: readonly ServiceField[],
): Partial<ServiceFields> =>
  Object.fromEntries(names.map((name) => [name, fields[name]]));

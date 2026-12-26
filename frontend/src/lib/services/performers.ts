import type { SettingsChange } from '@/lib/clinic-settings/settings-change';
import { formatMoney } from '@/lib/format/format';
import { shortName } from '@/lib/professionals/professional-texts';
import { priceText } from './service-texts';
import type {
  PerformerChange,
  ServiceListItem,
  ServicePerformer,
  ServiceProfessional,
} from './services-api';

const MAX_PRICE = 99_999_99;

/** O que a tela tem de cada pessoa. A duração fica em texto, como digitada. */
export interface PerformerValues {
  performs: boolean;
  priceCents: number | null;
  durationMinutes: string;
}

/** Só quem a pessoa mexeu, pelo id. */
export type PerformersDraft = Record<string, PerformerValues>;

/** O serviço novo começa sem ninguém marcado. */
export const newPerformers = (
  professionals: ServiceProfessional[],
): ServicePerformer[] =>
  professionals.map((person) => ({
    ...person,
    performs: false,
    isMe: false,
    priceCents: null,
    durationMinutes: null,
    version: null,
  }));

export const performerValues = ({
  performs,
  priceCents,
  durationMinutes,
}: ServicePerformer): PerformerValues => ({
  performs,
  priceCents,
  durationMinutes: durationMinutes === null ? '' : String(durationMinutes),
});

/** O que há de errado no preço ou na duração próprios. */
export function performerErrors(
  { performs, priceCents, durationMinutes }: PerformerValues,
  waitEnd: number,
) {
  const minutes = Number(durationMinutes);
  return {
    price:
      performs && priceCents !== null && priceCents > MAX_PRICE
        ? `O valor vai até ${formatMoney(MAX_PRICE)}.`
        : '',
    duration:
      !performs || durationMinutes === ''
        ? ''
        : minutes < 5 || minutes > 720
          ? 'Use de 5 a 720 minutos.'
          : minutes < waitEnd
            ? 'A espera precisa caber na duração do atendimento.'
            : '',
  };
}

/** O que muda em quem realiza, para a API e para o "o que muda". */
export function performersDraft(
  saved: ServicePerformer[],
  draft: PerformersDraft,
  /** Até que minuto vai a espera do serviço, ou zero. */
  waitEnd: number,
) {
  const people = saved.map((person) => {
    const values = draft[person.id] ?? performerValues(person);
    return { person, values, errors: performerErrors(values, waitEnd) };
  });
  const rows: SettingsChange[] = [];
  const changes: PerformerChange[] = [];
  let pricesChanged = false;
  let durationsChanged = false;
  let peopleChanged = false;
  const price = (cents: number | null) =>
    cents === null ? 'O padrão' : priceText(cents);
  const duration = (minutes: number | null) =>
    minutes === null ? 'A padrão' : `${minutes} min`;
  const yes = (on: boolean) => (on ? 'Realiza' : 'Não realiza');

  for (const { person, values } of people) {
    const { performs, priceCents } = values;
    const minutes =
      values.durationMinutes === '' ? null : Number(values.durationMinutes);
    const name = person.displayName;
    if (performs !== person.performs) {
      peopleChanged = true;
      rows.push({
        label: name,
        from: yes(person.performs),
        to: performs
          ? // O preço e a duração guardados voltam junto.
            [
              'Realiza',
              priceCents !== null && priceText(priceCents),
              minutes !== null && `${minutes} min`,
            ]
              .filter(Boolean)
              .join(', ')
          : yes(false),
      });
    }
    if (!performs) {
      if (person.performs) changes.push({ id: person.id, performs: false });
      continue;
    }
    const change: PerformerChange = { id: person.id, performs: true };
    if (priceCents !== person.priceCents) {
      pricesChanged = true;
      change.priceCents = priceCents;
      if (person.performs)
        rows.push({
          label: `Preço com ${shortName(name)}`,
          from: price(person.priceCents),
          to: price(priceCents),
        });
    }
    if (minutes !== person.durationMinutes) {
      durationsChanged = true;
      change.durationMinutes = minutes;
      if (person.performs)
        rows.push({
          label: `Duração com ${shortName(name)}`,
          from: duration(person.durationMinutes),
          to: duration(minutes),
        });
    }
    if (!person.performs || Object.keys(change).length > 2) {
      changes.push(change);
    }
  }
  const wrong = people.find(({ errors }) => errors.price || errors.duration);
  return {
    people,
    rows,
    changes,
    pricesChanged,
    durationsChanged,
    peopleChanged,
    performing: people.filter(({ values }) => values.performs),
    blocked: wrong
      ? `Corrija ${wrong.errors.price ? 'o preço' : 'a duração'} de ${wrong.person.displayName} para salvar.`
      : '',
  };
}

/** "Com Dra. Ana: R$ 320,00", nos cartões e na tabela. */
export const ownTermsTexts = (
  { performers }: Pick<ServiceListItem, 'performers'>,
  professionals: ServiceProfessional[],
): { price: string[]; duration: string[] } => {
  const nameOf = (id: string) =>
    shortName(
      professionals.find((person) => person.id === id)?.displayName ?? '',
    );
  return {
    price: performers.flatMap(({ professionalId, priceCents }) =>
      priceCents === null
        ? []
        : [`${nameOf(professionalId)}: ${priceText(priceCents)}`],
    ),
    duration: performers.flatMap(({ professionalId, durationMinutes }) =>
      durationMinutes === null
        ? []
        : [`${nameOf(professionalId)}: ${durationMinutes} min`],
    ),
  };
};

/** Quem faz o serviço, na ordem dos nomes. */
export const performersOf = (
  { performers }: Pick<ServiceListItem, 'performers'>,
  professionals: ServiceProfessional[],
): ServiceProfessional[] =>
  performers.flatMap(
    ({ professionalId }) =>
      professionals.find(({ id }) => id === professionalId) ?? [],
  );

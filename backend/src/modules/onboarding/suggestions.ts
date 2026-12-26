import type { ClinicType, ConsultationKind } from '@prisma/client';

/** Um serviço sugerido no passo a passo. */
export interface Suggestion {
  /** Diz qual é, mesmo que a pessoa mude o nome antes de salvar. */
  key: string;
  name: string;
  durationMinutes: number;
  priceCents: number;
  /** Já vem marcado. */
  isOffered: boolean;
  /** Aparece no link: todos, menos os retornos. */
  showOnline: boolean;
}

/** O que a pessoa não vê no passo a passo, mas o serviço precisa ter. */
export interface SuggestedDetails {
  /** A categoria, pela ordem fixa dela. */
  category: number;
  color: string;
  /** Vazio: um procedimento. */
  consultationKind: ConsultationKind | null;
}

const [FACIAL, BODY, INJECTABLES, , OTHERS] = [1, 2, 3, 4, 5];
const COLORS = {
  ...{ pink: '#D6457A', blue: '#1976D2', purple: '#7C5CC4' },
  ...{ green: '#2E9E5B', orange: '#E07B1F', gray: '#475467' },
};
type ColorName = keyof typeof COLORS;

type Row = Omit<Suggestion, 'showOnline'> & SuggestedDetails;
const row = (
  [key, name]: [string, string],
  [durationMinutes, reais]: [number, number],
  [category, color]: [number, ColorName],
  rest: Partial<Pick<Row, 'consultationKind' | 'isOffered'>> = {},
): Row => ({
  ...{ key, name, durationMinutes, priceCents: reais * 100, category },
  ...{ color: COLORS[color], consultationKind: null, isOffered: true },
  ...rest,
});

const FACIAL_EVALUATION = row(
  ['avaliacao-facial', 'Avaliação facial'],
  ...([
    [30, 150],
    [FACIAL, 'blue'],
  ] as [[number, number], [number, ColorName]]),
  { consultationKind: 'EVALUATION' },
);
const BODY_SERVICES = {
  drainage: row(
    ['drenagem-linfatica', 'Drenagem linfática'],
    [50, 150],
    [BODY, 'green'],
  ),
  cryolipolysis: row(
    ['criolipolise', 'Criolipólise'],
    [60, 600],
    [BODY, 'purple'],
  ),
  massage: row(
    ['massagem-modeladora', 'Massagem modeladora'],
    [50, 200],
    [BODY, 'gray'],
  ),
};

const CATALOG: Record<ClinicType, Row[]> = {
  FACIAL_HARMONIZATION: [
    FACIAL_EVALUATION,
    row(
      ['toxina-botulinica', 'Toxina botulínica'],
      [45, 1200],
      [INJECTABLES, 'pink'],
    ),
    row(
      ['preenchimento-labial', 'Preenchimento labial'],
      [60, 1350],
      [INJECTABLES, 'purple'],
    ),
    row(
      ['bioestimulador-de-colageno', 'Bioestimulador de colágeno'],
      [60, 950],
      [INJECTABLES, 'green'],
    ),
    row(['retorno', 'Retorno'], [30, 0], [FACIAL, 'gray'], {
      consultationKind: 'RETURN',
    }),
  ],
  FACIAL_AND_BODY: [
    FACIAL_EVALUATION,
    row(['limpeza-de-pele', 'Limpeza de pele'], [60, 180], [FACIAL, 'pink']),
    BODY_SERVICES.drainage,
    row(['peeling-quimico', 'Peeling químico'], [45, 250], [FACIAL, 'orange']),
    BODY_SERVICES.cryolipolysis,
    BODY_SERVICES.massage,
    row(
      ['radiofrequencia-facial', 'Radiofrequência facial'],
      [40, 220],
      [FACIAL, 'blue'],
      { isOffered: false },
    ),
    row(['microagulhamento', 'Microagulhamento'], [60, 500], [FACIAL, 'pink'], {
      isOffered: false,
    }),
  ],
  BODY: Object.values(BODY_SERVICES),
  MICROPIGMENTATION: [
    row(
      ['design-de-sobrancelhas', 'Design de sobrancelhas'],
      [40, 80],
      [FACIAL, 'blue'],
    ),
    row(
      ['micropigmentacao-sobrancelhas', 'Micropigmentação de sobrancelhas'],
      [120, 900],
      [FACIAL, 'purple'],
    ),
    row(
      ['micropigmentacao-labial', 'Micropigmentação labial'],
      [120, 1100],
      [FACIAL, 'pink'],
    ),
    row(['retoque', 'Retoque'], [60, 250], [FACIAL, 'orange']),
  ],
  LASER_HAIR_REMOVAL: [
    row(['laser-axilas', 'Axilas'], [15, 90], [BODY, 'blue']),
    row(
      ['laser-virilha-completa', 'Virilha completa'],
      [30, 180],
      [BODY, 'purple'],
    ),
    row(
      ['laser-pernas-inteiras', 'Pernas inteiras'],
      [50, 350],
      [BODY, 'green'],
    ),
    row(['laser-buco', 'Buço'], [10, 60], [FACIAL, 'pink']),
  ],
  DERMATOLOGY: [
    row(
      ['consulta-dermatologica', 'Consulta dermatológica'],
      [40, 400],
      [FACIAL, 'blue'],
      { consultationKind: 'OTHER' },
    ),
    row(['peeling', 'Peeling'], [40, 300], [FACIAL, 'orange']),
    row(['laser-fracionado', 'Laser fracionado'], [60, 1300], [FACIAL, 'pink']),
    row(['retorno-dermatologico', 'Retorno'], [20, 0], [FACIAL, 'gray'], {
      consultationKind: 'RETURN',
    }),
  ],
  OTHER: [
    row(['avaliacao', 'Avaliação'], [30, 150], [OTHERS, 'blue'], {
      consultationKind: 'EVALUATION',
    }),
  ],
};

/** As sugestões de cada tipo, com o que a tela mostra. */
export const SUGGESTIONS = Object.fromEntries(
  Object.entries(CATALOG).map(([type, rows]) => [
    type,
    rows.map(({ consultationKind, category: _c, color: _color, ...shown }) => ({
      ...shown,
      showOnline: consultationKind !== 'RETURN',
    })),
  ]),
) as Record<ClinicType, Suggestion[]>;

/** O que a pessoa adiciona à lista entra como um procedimento em "Outros". */
const ADDED: SuggestedDetails = {
  ...{ category: OTHERS, color: COLORS.gray, consultationKind: null },
};
const DETAILS = new Map(
  Object.values(CATALOG)
    .flat()
    .map(({ key, category, color, consultationKind }) => [
      key,
      { category, color, consultationKind },
    ]),
);

export const detailsOf = (key: string | null | undefined): SuggestedDetails =>
  DETAILS.get(key ?? '') ?? ADDED;

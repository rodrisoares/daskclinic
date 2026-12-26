import { formatDate, formatMoney } from '@/lib/format/format';
import { clockTime } from '@/lib/notifications/notification-times';
import type {
  ConsultationKind,
  ServiceKind,
  ServiceListItem,
} from './services-api';

export const KINDS: Record<ServiceKind, string> = {
  PROCEDURE: 'Procedimento',
  CONSULTATION: 'Consulta',
};

export const CONSULTATION_KINDS: Record<ConsultationKind, string> = {
  EVALUATION: 'Avaliação',
  RETURN: 'Retorno',
  OTHER: 'Outra',
};

/** As cores da faixa na agenda. O `text` é a cor do "✓" por cima. */
export const SERVICE_COLORS = [
  { hex: '#D6457A', name: 'Rosa', text: '#FFFFFF' },
  { hex: '#1976D2', name: 'Azul', text: '#FFFFFF' },
  { hex: '#7C5CC4', name: 'Lilás', text: '#FFFFFF' },
  { hex: '#2E9E5B', name: 'Verde', text: '#FFFFFF' },
  { hex: '#E07B1F', name: 'Laranja', text: '#1A1A2E' },
  { hex: '#475467', name: 'Grafite', text: '#FFFFFF' },
];

export const colorName = (hex: string): string =>
  SERVICE_COLORS.find((color) => color.hex === hex)?.name ?? hex;

/** "1 serviço", "3 serviços". */
export const countText = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

type Service = ServiceListItem;

/** "Procedimento", "Consulta · avaliação". */
export const kindText = ({
  kind,
  consultationKind,
}: Pick<Service, 'kind' | 'consultationKind'>): string =>
  consultationKind
    ? `${KINDS[kind]} · ${CONSULTATION_KINDS[consultationKind].toLowerCase()}`
    : KINDS[kind];

export const priceText = (cents: number): string =>
  cents === 0 ? 'Sem valor' : formatMoney(cents);

export function situationText(
  { isActive, deactivatedAt }: Pick<Service, 'isActive' | 'deactivatedAt'>,
  timeZone: string,
): string {
  if (isActive) return 'Ativo';
  return deactivatedAt
    ? `Inativo desde ${formatDate(clockTime(deactivatedAt, timeZone))}`
    : 'Inativo';
}

/** "Retorno em 15 dias", ou "Retorno a cada 2 meses" quando fecha em meses. */
const returnText = (days: number): string =>
  days >= 60 && days % 30 === 0
    ? `Retorno a cada ${days / 30} meses`
    : `Retorno em ${countText(days, 'dia', 'dias')}`;

/** O que o serviço tem além do básico, em etiquetas curtas. */
export function extrasOf(service: Service): string[] {
  const { consultationKind, priceCents, prepMinutes } = service;
  const { waitStartMinutes: start, waitDurationMinutes: wait } = service;
  const { returnAfterDays, suggestedSessions } = service;
  return [
    ...(consultationKind === 'EVALUATION' && priceCents === 0
      ? ['Gratuita, não entra no faturamento']
      : []),
    ...(consultationKind === 'RETURN'
      ? ['Ligado ao procedimento de origem']
      : []),
    ...(prepMinutes > 0 ? [`Preparo de ${prepMinutes} min`] : []),
    ...(start && wait ? [`Espera do minuto ${start} ao ${start + wait}`] : []),
    ...(returnAfterDays ? [returnText(returnAfterDays)] : []),
    ...(suggestedSessions
      ? [countText(suggestedSessions, 'sessão sugerida', 'sessões sugeridas')]
      : []),
  ];
}

/** A coluna "No link" da tabela. */
export const linkText = ({
  showOnline,
  showPriceOnline,
}: Pick<Service, 'showOnline' | 'showPriceOnline'>): string =>
  !showOnline ? 'Não aparece' : showPriceOnline ? 'Com preço' : 'Sem preço';

/** O que ainda usa o serviço, para quem vai inativar. */
export const usageText = ({
  futureAppointments,
  soldPackages,
}: Service['usage']): string => {
  const appointments =
    futureAppointments === 0
      ? 'Nenhum agendamento futuro'
      : countText(
          futureAppointments,
          'agendamento futuro',
          'agendamentos futuros',
        );
  const packages =
    soldPackages === 0
      ? 'nenhum pacote vendido'
      : countText(soldPackages, 'pacote vendido', 'pacotes vendidos');
  const total = futureAppointments + soldPackages;
  return `${appointments} e ${packages} ${total > 1 ? 'usam' : 'usa'} este serviço.${total === 0 ? '' : total === 1 ? ' Ele continua valendo.' : ' Eles continuam valendo.'}`;
};

const simple = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

/** Se o nome tem o que foi buscado, sem ligar para acentos nem maiúsculas. */
export const matchesSearch = (name: string, search: string): boolean =>
  simple(name).includes(simple(search));

export const isSameName = (a: string, b: string): boolean =>
  simple(a) === simple(b);

import { MAX_SEATS, seatsText } from '@/lib/plan/plan-prices';
import { joinNames } from '@/lib/session/person';
import type { SubscriptionView } from './subscription-api';

export interface SeatChange {
  /** `NaN` com o campo vazio. */
  seats: number;
  /** Por que essa quantidade não serve. Vazio quando serve. */
  problem: string;
  /** A saída está em Usuários. */
  leadsToTeam: boolean;
  /** Quantos precisam perder a vaga. Só em somente leitura. */
  mustRelease: number;
}

/** Confere a quantidade digitada. */
export function checkSeats(
  text: string,
  { seats: current, seatHolders, situation }: SubscriptionView,
): SeatChange {
  const isReadOnly = situation === 'READ_ONLY';
  const seats = /^\d+$/.test(text) ? Number(text) : NaN;
  const excess = Number.isNaN(seats)
    ? 0
    : Math.max(0, seatHolders.length - seats);
  const no = (problem: string, leadsToTeam = false): SeatChange => ({
    ...{ seats, problem, leadsToTeam },
    mustRelease: 0,
  });

  if (Number.isNaN(seats)) {
    return no('Digite a quantidade de vagas, só com números.');
  }
  if (seats < 1) return no('O mínimo é 1 vaga.');
  if (seats > MAX_SEATS) return no(`O máximo é ${MAX_SEATS} vagas.`);
  if (isReadOnly && seats > current) {
    return no(
      'Em somente leitura, só dá para diminuir. Para aumentar, primeiro é preciso pagar.',
    );
  }
  if (!isReadOnly && excess > 0) {
    const used = seatHolders.length;
    const invites = seatHolders.filter(({ kind }) => kind === 'invite');
    const cancel =
      invites.length === 0
        ? ''
        : invites.length === 1
          ? `cancele o convite de ${invites[0].name} ou `
          : 'cancele um convite pendente ou ';
    return no(
      `${seatsText(used)} ${used === 1 ? 'está' : 'estão'} em uso. Para ficar com ${seats}, ${excess > 1 ? `libere ${excess}: ` : ''}${cancel}desative alguém com agenda em Usuários.`,
      true,
    );
  }
  return { seats, problem: '', leadsToTeam: false, mustRelease: excess };
}

/** O valor por mês com essas vagas. Só faz sentido para quem vê os valores. */
export const monthlyWith = (
  { baseCents, seatCents }: SubscriptionView,
  seats: number,
): number => (baseCents ?? 0) + (seatCents ?? 0) * (seats - 1);

/** "1 convite pendente · nenhuma vaga livre" */
export function seatsSummary({
  seats,
  seatHolders,
  situation,
}: SubscriptionView): string {
  const invites = seatHolders.filter(({ kind }) => kind === 'invite').length;
  const free = Math.max(0, seats - seatHolders.length);
  const parts = [
    invites > 0 &&
      `${invites} ${invites === 1 ? 'convite pendente' : 'convites pendentes'}`,
    free === 0
      ? 'nenhuma vaga livre'
      : `${free} ${free === 1 ? 'vaga livre' : 'vagas livres'}`,
    situation === 'TRIAL' && 'no teste, muda sem custo',
  ].filter(Boolean);
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Pronto: agora são 2 vagas, e Carla Souza perdeu a agenda." */
export function seatsChangedText(
  before: SubscriptionView,
  seats: number,
  released: SubscriptionView['seatHolders'],
): string {
  const what = released.map(({ kind, name, isMe }) =>
    kind === 'invite'
      ? `o convite de ${name} foi cancelado`
      : isMe
        ? 'você deixou de atender'
        : `${name} perdeu a agenda`,
  );
  const tail =
    before.situation === 'TRIAL'
      ? ', sem custo no teste'
      : what.length > 0
        ? `, e ${joinNames(what)}`
        : '';
  const price =
    before.situation !== 'TRIAL' &&
    before.readOnlyBecause !== 'TRIAL' &&
    seats < before.seats
      ? ' O valor muda a partir do ciclo seguinte.'
      : '';
  return `Pronto: agora ${seats === 1 ? 'é' : 'são'} ${seatsText(seats)}${tail}.${price}`;
}

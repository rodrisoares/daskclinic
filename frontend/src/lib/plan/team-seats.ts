import { MAX_SEATS } from './plan-prices';

/** A equipe do simulador do site. */
export interface Team {
  /** Se quem é dono(a) também atende. */
  ownerSees: boolean;
  professionals: number;
  receptionists: number;
}

/** Quem atende ocupa vaga, e o mínimo é 1. */
export const teamSeats = ({ ownerSees, professionals }: Team): number =>
  Math.max(1, professionals + (ownerSees ? 1 : 0));

export const maxProfessionals = (ownerSees: boolean): number =>
  MAX_SEATS - (ownerSees ? 1 : 0);

/** Troca se quem é dono(a) atende, sem o total passar do limite. */
export const withOwner = (team: Team, ownerSees: boolean): Team => ({
  ...team,
  ownerSees,
  professionals: Math.min(team.professionals, maxProfessionals(ownerSees)),
});

export const countText = (count: number, one: string, many: string): string =>
  `${count} ${count === 1 ? one : many}`;

/** Quem ocupa vaga, por extenso. */
export function insideText(team: Team): string {
  const { ownerSees, professionals } = team;
  const seats = teamSeats(team);
  const who = [
    ownerSees && 'dono(a) que atende',
    professionals > 0 &&
      countText(professionals, 'profissional', 'profissionais'),
  ].filter(Boolean);
  if (who.length === 0) {
    return 'Ninguém da equipe tem agenda, mas o mínimo é 1 vaga: o preço é calculado com 1, e ela fica livre para quem começar a atender.';
  }
  return `${seats === 1 ? 'Ocupa' : 'Ocupam'} vaga: ${who.join(' e ')}. No total, ${countText(seats, 'vaga', 'vagas')}.`;
}

/** Quem não ocupa vaga, por extenso. */
export function outsideText({ ownerSees, receptionists }: Team): string {
  const who = [
    receptionists > 0 &&
      countText(receptionists, 'recepcionista', 'recepcionistas'),
    !ownerSees && 'dono(a) que não atende',
  ].filter(Boolean);
  if (who.length === 0) {
    return 'Ninguém fora das vagas. Recepção e dono(a) que não atende entram aqui, sem mudar o preço.';
  }
  return `Fora das vagas: ${who.join(' e ')}. O preço não muda.`;
}

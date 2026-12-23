import type { Prisma } from '@prisma/client';

/** De quanto em quanto tempo: toda hora cheia, ou todo dia numa hora. */
export type Schedule =
  | { every: 'hour' }
  /** A hora é a de São Paulo. */
  | { every: 'day'; atHour: number };

/** Uma tarefa agendada. Rodar duas vezes seguidas não repete o efeito. */
export interface ScheduledTask {
  /** O nome fica gravado no histórico e não muda. */
  readonly name: string;
  readonly schedule: Schedule;
  /** Devolve números para o histórico, sem dados pessoais. */
  run(now: Date): Promise<Prisma.InputJsonObject>;
}

export const SCHEDULED_TASKS = Symbol('SCHEDULED_TASKS');

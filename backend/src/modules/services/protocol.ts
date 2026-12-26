import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

/** Um passo do protocolo. O id não muda com o texto. */
export interface ProtocolStep {
  id: string;
  text: string;
}

/** Os passos gravados. Vazio: o protocolo nunca foi escrito. */
export const storedSteps = (steps: Prisma.JsonValue): ProtocolStep[] =>
  (steps ?? []) as unknown as ProtocolStep[];

export const stepTexts = (steps: readonly ProtocolStep[]): string[] =>
  steps.map(({ text }) => text);

/** O passo que já existia mantém o id. Repetido ou de fora, ganha um novo. */
export function mergeSteps(
  current: readonly ProtocolStep[],
  wanted: readonly { id?: string | null; text: string }[],
): ProtocolStep[] {
  const free = new Set(current.map(({ id }) => id));
  return wanted.map(({ id, text }) => ({
    id: id && free.delete(id) ? id : randomUUID(),
    text,
  }));
}

/** As colunas do protocolo. Sem passos, ele deixa de existir. */
export const protocolColumns = (
  steps: ProtocolStep[],
  updatedById: string,
  updatedAt = new Date(),
) =>
  steps.length === 0
    ? {
        protocolSteps: Prisma.DbNull,
        ...{ protocolUpdatedAt: null, protocolUpdatedById: null },
      }
    : {
        protocolSteps: steps as unknown as Prisma.InputJsonArray,
        ...{ protocolUpdatedAt: updatedAt, protocolUpdatedById: updatedById },
      };

import type { Prisma } from '@prisma/client';
import { runAsClinic } from '../../common/context/request-context';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { activeMembership } from '../team/team-access';
import { lockClinic } from './lock-clinic';

/** Uma gravação nos cadastros da clínica: a transação e quem pediu. */
export interface Saving {
  tx: Prisma.TransactionClient;
  clinicId: string;
  auth: AuthSession;
  client: ClientInfo;
}

/** Várias leituras da clínica numa transação só. */
export const readInClinic = <T>(
  prisma: PrismaService,
  clinicId: string,
  run: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> => runAsClinic(clinicId, () => prisma.$transaction(run));

/** Uma gravação por vez na clínica, com a auditoria na mesma transação. */
export function saveInClinic<T>(
  prisma: PrismaService,
  auth: AuthSession,
  client: ClientInfo,
  run: (saving: Saving) => Promise<T>,
): Promise<T> {
  const clinicId = activeMembership(auth).clinic.id;
  return runAsClinic(clinicId, () =>
    prisma.$transaction(async (tx) => {
      await lockClinic(tx, clinicId);
      return run({ tx, clinicId, auth, client });
    }),
  );
}

/** Quem escreveu de verdade, também no acesso de suporte. */
export const authorOf = ({ support, user }: AuthSession): string =>
  support?.staff.id ?? user.id;

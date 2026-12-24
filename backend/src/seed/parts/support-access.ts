import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { clinicId, userId } from './accounts';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** Um acesso de suporte que já terminou, para a página da clínica. */
export const supportAccess: SeedPart = {
  name: 'acessos de suporte',
  async run({ tx, now }) {
    const clinic = clinicId('modelo');
    const startedAt = new Date(now.getTime() - 14 * DAY_MS);
    const endedAt = new Date(startedAt.getTime() + 12 * MINUTE_MS);
    const id = seedId('support-access:modelo:julia');
    const access = {
      clinicId: clinic,
      platformUserId: userId('julia'),
      reason: 'dúvida sobre os convites da equipe',
      ...{ startedAt, endedAt, writeUnlockedUntil: null },
      expiresAt: new Date(startedAt.getTime() + 15 * MINUTE_MS),
      endedReason: 'MANUAL' as const,
    };
    await tx.supportAccess.upsert({
      where: { id },
      create: { id, ...access },
      update: access,
    });
    const viewId = seedId('support-access-view:modelo:julia');
    const view = {
      ...{ clinicId: clinic, supportAccessId: id, startedAt, endedAt },
      ...{ userId: userId('fernanda'), role: 'RECEPTION' as const },
      ...{ isHolder: false, wasUnlocked: false },
    };
    await tx.supportAccessView.upsert({
      where: { id: viewId },
      create: { id: viewId, ...view },
      update: view,
    });
    return 1;
  },
};

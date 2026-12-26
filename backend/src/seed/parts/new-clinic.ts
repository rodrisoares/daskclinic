import { sha256 } from '../../common/crypto/sha256';
import { DEFAULT_TIME_ZONE } from '../../common/utils/zoned-time';
import { removeAgendaProfiles } from '../remove-agenda-profiles';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { userId } from './accounts';
import { FIRST_PRICE_TABLE_ID } from './subscriptions';

const DAY_MS = 24 * 60 * 60_000;

export const NEW_CLINIC_ID = seedId('clinic:vitta');
export const HOLDER_INVITE_ID = seedId('invite:vitta:holder');

/**
 * Uma clínica criada pelo super admin, com o convite ainda não aceito. Para ter
 * o link, é só reenviar o convite na página dela.
 */
export const newClinic: SeedPart = {
  name: 'clínica com convite pendente',
  async run({ tx, now }) {
    const id = NEW_CLINIC_ID;
    const createdAt = new Date(now.getTime() - DAY_MS);
    const clinic = {
      name: 'Espaço Vitta Estética',
      slug: 'espaco-vitta-estetica',
      type: 'FACIAL_AND_BODY',
      timezone: DEFAULT_TIME_ZONE,
      createdById: userId('bruno'),
      ...{ blockedAt: null, blockedKind: null },
      ...{ blockedReason: null, blockedById: null },
    } as const;
    await tx.clinic.upsert({
      where: { id },
      create: { id, ...clinic, createdAt },
      update: clinic,
    });
    // Quem aceitou o exemplo volta ao começo.
    await removeAgendaProfiles(tx, { clinicId: id });
    await tx.clinicMember.deleteMany({ where: { clinicId: id } });
    await tx.subscriptionNotice.deleteMany({ where: { clinicId: id } });
    await tx.priceChange.deleteMany({ where: { clinicId: id } });
    const subscription = {
      status: 'TRIAL',
      seats: 1,
      cycle: 'MONTHLY',
      priceTableId: FIRST_PRICE_TABLE_ID,
      // O teste só começa quando o convite for aceito.
      ...{ trialStartedAt: null, trialEndsAt: null },
      ...{ pastDueSince: null, readOnlySince: null },
      ...{ cancelEffectiveAt: null, purgeAt: null },
    } as const;
    await tx.subscription.upsert({
      where: { clinicId: id },
      create: { clinicId: id, ...subscription },
      update: subscription,
    });
    const invite = {
      clinicId: id,
      name: 'Simone Barros',
      email: 'simone.barros@exemplo.com',
      role: 'OWNER',
      becomesHolder: true,
      // De um link que ninguém tem.
      tokenHash: sha256(HOLDER_INVITE_ID),
      status: 'PENDING',
      lastSentAt: createdAt,
      expiresAt: new Date(createdAt.getTime() + 7 * DAY_MS),
      newInviteRequestedAt: null,
      invitedById: userId('bruno'),
      ...{ acceptedAt: null, acceptedUserId: null, canceledAt: null },
      createdAt,
    } as const;
    await tx.clinicInvite.upsert({
      where: { id: HOLDER_INVITE_ID },
      create: { id: HOLDER_INVITE_ID, ...invite },
      update: invite,
    });
    return 1;
  },
};

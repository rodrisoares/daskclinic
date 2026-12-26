import { sha256 } from '../../common/crypto/sha256';
import { removeAgendaProfiles } from '../remove-agenda-profiles';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { clinicId, userId } from './accounts';

const DAY_MS = 24 * 60 * 60_000;
const INVITE_MS = 7 * DAY_MS;

/**
 * Os convites da Clínica Modelo. Nenhum e-mail sai daqui: para ter o link, é só
 * reenviar o convite na tela de Usuários.
 */
const INVITES = [
  // Já tem conta: é a titular do Instituto Aurora.
  {
    name: 'Marina Castro',
    email: 'marina.castro@exemplo.com',
    role: 'PROFESSIONAL',
    sentDaysAgo: 0,
    hasRequestedNew: false,
  },
  {
    name: 'Tatiane Moura',
    email: 'tatiane.moura@exemplo.com',
    role: 'RECEPTION',
    sentDaysAgo: 14,
    hasRequestedNew: true,
  },
] as const;

export const team: SeedPart = {
  name: 'convites e vagas',
  async run({ tx, now }) {
    const clinic = clinicId('modelo');
    for (const { sentDaysAgo, hasRequestedNew, ...person } of INVITES) {
      const { email } = person;
      const id = seedId(`invite:modelo:${email}`);
      // Quem aceitou o exemplo, ou foi convidado de novo, volta ao começo.
      const member = { clinicId: clinic, user: { email } };
      await removeAgendaProfiles(tx, member);
      await tx.clinicMember.deleteMany({ where: member });
      await tx.clinicInvite.updateMany({
        where: { clinicId: clinic, email, status: 'PENDING', id: { not: id } },
        data: { status: 'CANCELED', canceledAt: now },
      });
      const sentAt = new Date(now.getTime() - sentDaysAgo * DAY_MS);
      const data = {
        ...person,
        clinicId: clinic,
        // De um link que ninguém tem.
        tokenHash: sha256(id),
        status: 'PENDING' as const,
        lastSentAt: sentAt,
        expiresAt: new Date(sentAt.getTime() + INVITE_MS),
        newInviteRequestedAt: hasRequestedNew
          ? new Date(now.getTime() - DAY_MS)
          : null,
        invitedById: userId('ana'),
        acceptedAt: null,
        acceptedUserId: null,
        canceledAt: null,
        createdAt: sentAt,
      };
      await tx.clinicInvite.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      });
    }
    // A Ana aumentou de 3 para 4 ao convidar. O histórico só cresce.
    await tx.seatChange.createMany({
      data: [
        {
          id: seedId('seat-change:modelo:4'),
          clinicId: clinic,
          fromSeats: 3,
          toSeats: 4,
          source: 'OWNER',
          changedById: userId('ana'),
          createdAt: now,
        },
      ],
      skipDuplicates: true,
    });
    return INVITES.length;
  },
};

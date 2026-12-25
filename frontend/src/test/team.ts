import type { TeamInvite, TeamMember, TeamView } from '@/lib/team/team-api';

const DAY = 24 * 60 * 60_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();

export const teamMember = (
  changes: Partial<TeamMember> & Pick<TeamMember, 'id' | 'name' | 'role'>,
): TeamMember => ({
  email: `${changes.id}@exemplo.com`,
  phone: '11987654321',
  photo: null,
  isHolder: false,
  alsoAttends: false,
  takesSeat: changes.role === 'PROFESSIONAL',
  isActive: true,
  isMe: false,
  lastAccess: { at: at(-10), browser: 'Chrome', os: 'Windows' },
  deactivated: null,
  twoFactorEnabled: false,
  canResetTwoFactor: false,
  tempPassword: null,
  pendingEmail: null,
  hasOwnershipRequest: false,
  ...changes,
});

export const teamInvite = (
  changes: Partial<TeamInvite> & Pick<TeamInvite, 'id' | 'name' | 'role'>,
): TeamInvite => ({
  email: `${changes.id}@exemplo.com`,
  alsoAttends: false,
  takesSeat: changes.role === 'PROFESSIONAL',
  sentAt: at(-1),
  expiresAt: at(6),
  isExpired: false,
  newInviteRequestedAt: null,
  ...changes,
});

/** A equipe da Clínica Modelo, vista por quem é titular. */
export function teamView(changes: Partial<TeamView> = {}): TeamView {
  return {
    seats: {
      total: 5,
      used: 4,
      monthlyCents: 25900,
      nextMonthlyCents: 30800,
      isTrial: false,
    },
    holderName: 'Ana Lima',
    members: [
      teamMember({
        id: 'ana',
        name: 'Ana Lima',
        role: 'OWNER',
        isHolder: true,
        alsoAttends: true,
        takesSeat: true,
        isMe: true,
      }),
      teamMember({ id: 'paulo', name: 'Paulo Andrade', role: 'OWNER' }),
      teamMember({
        id: 'carla',
        name: 'Carla Souza',
        role: 'PROFESSIONAL',
        twoFactorEnabled: true,
        canResetTwoFactor: true,
        pendingEmail: 'carla.nova@exemplo.com',
      }),
      teamMember({
        id: 'lucas',
        name: 'Lucas Pereira',
        role: 'RECEPTION',
        lastAccess: null,
        tempPassword: { expiresAt: at(1) },
      }),
      teamMember({
        id: 'marina',
        name: 'Marina Torres',
        role: 'PROFESSIONAL',
        takesSeat: false,
        isActive: false,
        deactivated: { at: '2026-12-01T15:00:00.000Z', byName: 'Ana Lima' },
      }),
    ],
    invites: [
      teamInvite({ id: 'castro', name: 'Marina Castro', role: 'PROFESSIONAL' }),
      teamInvite({
        id: 'tatiane',
        name: 'Tatiane Moura',
        role: 'RECEPTION',
        isExpired: true,
        sentAt: '2026-11-24T15:00:00.000Z',
        expiresAt: '2026-12-01T15:00:00.000Z',
        newInviteRequestedAt: '2026-12-02T15:00:00.000Z',
      }),
    ],
    twoFactorRequirements: [],
    ...changes,
  };
}

/** A mesma equipe, vista por Paulo, que é dono sem ser titular. */
export function teamViewOfPaulo(): TeamView {
  const team = teamView();
  return {
    ...team,
    members: team.members.map((member) => ({
      ...member,
      isMe: member.id === 'paulo',
    })),
  };
}

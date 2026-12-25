import { api } from '@/lib/api/client';
import type { PersonPhoto } from '@/lib/images/person-photo';
import type { ClinicRole } from '@/lib/session/session-api';

export interface TeamMember {
  /** O id do vínculo com a clínica, e não o da conta. */
  id: string;
  name: string;
  photo: PersonPhoto | null;
  email: string;
  /** Só os 11 números, com o DDD. */
  phone: string | null;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  isActive: boolean;
  isMe: boolean;
  lastAccess: { at: string; browser: string | null; os: string | null } | null;
  deactivated: { at: string; byName: string | null } | null;
  twoFactorEnabled: boolean;
  /** O 2FA de quem é dono daqui ou de outra clínica, só o suporte desliga. */
  canResetTwoFactor: boolean;
  /** Ainda não trocou a senha temporária, vencida ou não. */
  tempPassword: { expiresAt: string | null } | null;
  /** O e-mail novo que espera a pessoa confirmar. */
  pendingEmail: string | null;
  /** Tem um pedido de titularidade aberto, que cai se sair ou mudar de papel. */
  hasOwnershipRequest: boolean;
}

/** Um papel que precisa do 2FA para entrar na clínica. */
export interface TwoFactorRequirement {
  role: ClinicRole;
  since: string;
  byName: string;
}

export interface TeamInvite {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  alsoAttends: boolean;
  takesSeat: boolean;
  sentAt: string;
  expiresAt: string;
  isExpired: boolean;
  newInviteRequestedAt: string | null;
}

export interface TeamSeats {
  total: number;
  used: number;
  /** O valor do plano por mês, hoje e com uma vaga a mais. */
  monthlyCents: number | null;
  nextMonthlyCents: number | null;
  isTrial: boolean;
}

/** A tela de Usuários inteira. Toda ação devolve a versão nova dela. */
export interface TeamView {
  seats: TeamSeats;
  holderName: string | null;
  members: TeamMember[];
  invites: TeamInvite[];
  twoFactorRequirements: TwoFactorRequirement[];
}

export interface NewPerson {
  name: string;
  email: string;
  role: ClinicRole;
  alsoAttends?: boolean;
}

/** Só o que mudou, com a senha de quem está mudando. */
export interface PersonChanges {
  name?: string;
  email?: string;
  phone?: string | null;
  password: string;
}

export const teamKey = (clinicId: string | null | undefined) => [
  'team',
  clinicId ?? '',
];

const member = (id: string) => `/team/members/${encodeURIComponent(id)}`;
const invite = (id: string) => `/team/invites/${encodeURIComponent(id)}`;

/** As rotas da equipe da clínica aberta. Só para donos. */
export const teamApi = {
  view: (signal?: AbortSignal) => api.get<TeamView>('/team', { signal }),

  invite: (person: NewPerson) => api.post<TeamView>('/team/invites', person),
  resendInvite: (id: string) => api.post<TeamView>(`${invite(id)}/resend`),
  updateInvite: (id: string, changes: Omit<PersonChanges, 'phone'>) =>
    api.patch<TeamView>(invite(id), changes),
  cancelInvite: (id: string) => api.delete<TeamView>(invite(id)),

  create: (person: NewPerson & { tempPassword: string }) =>
    api.post<TeamView>('/team/members', person),
  update: (id: string, changes: PersonChanges) =>
    api.patch<TeamView>(member(id), changes),
  cancelEmailChange: (id: string) =>
    api.delete<TeamView>(`${member(id)}/email-change`),
  setTempPassword: (id: string, tempPassword: string) =>
    api.post<TeamView>(`${member(id)}/temp-password`, { tempPassword }),
  changeRole: (id: string, role: ClinicRole) =>
    api.post<TeamView>(`${member(id)}/role`, { role }),
  deactivate: (id: string) => api.post<TeamView>(`${member(id)}/deactivate`),
  reactivate: (id: string) => api.post<TeamView>(`${member(id)}/reactivate`),
  disableTwoFactor: (id: string, password: string) =>
    api.post<TeamView>(`${member(id)}/two-factor/disable`, { password }),

  requireTwoFactor: (role: ClinicRole, required: boolean, password: string) =>
    api.post<TeamView>('/team/two-factor-requirement', {
      role,
      required,
      password,
    }),

  setAttendance: (alsoAttends: boolean) =>
    api.post<TeamView>('/team/attendance', { alsoAttends }),
  /** Sempre uma a mais que as de agora. */
  increaseSeats: (seats: number) =>
    api.post<TeamView>('/team/seats', { seats }),
};

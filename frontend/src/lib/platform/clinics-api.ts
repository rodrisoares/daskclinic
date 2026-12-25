import { api } from '@/lib/api/client';
import type { PersonPhoto } from '@/lib/images/person-photo';
import type { BillingCycle } from '@/lib/plan/plan-prices';
import type { ClinicRole, ClinicSituation } from '@/lib/session/session-api';
import type { DocumentKind } from './documents-api';

export type ClinicType =
  | 'FACIAL_AND_BODY'
  | 'FACIAL_HARMONIZATION'
  | 'BODY'
  | 'MICROPIGMENTATION'
  | 'LASER_HAIR_REMOVAL'
  | 'DERMATOLOGY'
  | 'OTHER';
export type BlockKind = 'FRAUD' | 'ABUSE' | 'COURT_ORDER';
/** Como a equipe conferiu quem é a pessoa. */
export type IdentityProof =
  'VIDEO_CALL' | 'PHONE_CALL' | 'OTHER_OWNER' | 'OTHER';

/** O convite de quem vai ser titular de uma clínica criada pela equipe. */
export interface HolderInvite {
  id: string;
  name: string;
  email: string;
  status: 'PENDING' | 'EXPIRED' | 'DECLINED';
  sentAt: string;
  expiresAt: string;
  newInviteRequestedAt: string | null;
  /** Com 0, já dá para reenviar. */
  resendInSeconds: number;
}

/** Uma clínica da lista. Os valores vêm vazios para o atendente. */
export interface ClinicSummary {
  id: string;
  name: string;
  type: ClinicType | null;
  timezone: string;
  holder: { name: string; email: string } | null;
  /** Só enquanto ninguém é titular. */
  holderInvite: HolderInvite | null;
  situation: ClinicSituation;
  cycle: BillingCycle;
  monthlyCents: number | null;
  seats: number;
  usedSeats: number;
  createdAt: string;
  createdByPlatform: boolean;
  lastActivityAt: string | null;
  /** Vazio também antes do aceite do convite. */
  trialEndsAt: string | null;
  graceEndsAt: string | null;
  readOnlySince: string | null;
  readOnlyBecause: 'TRIAL' | 'PAST_DUE' | null;
  blocked: {
    at: string;
    kind: BlockKind;
    reason: string;
    byName: string;
  } | null;
  canceledAt: string | null;
  purgeAt: string | null;
}

export interface FreshClinic {
  id: string;
  name: string;
  timezone: string;
  createdAt: string;
  trialEndsAt: string | null;
  createdByPlatform: boolean;
}

export interface EndingClinic {
  id: string;
  name: string;
  timezone: string;
  endsAt: string;
}

/** O que pede uma ação hoje, sem os filtros da lista. */
export interface ClinicsAttention {
  trials: EndingClinic[];
  graces: EndingClinic[];
  fresh: FreshClinic[];
}

export interface ClinicsList {
  items: ClinicSummary[];
  /** Quantas há com os filtros. */
  total: number;
  counts: Record<'ALL' | ClinicSituation, number>;
  attention: ClinicsAttention;
}

export type ClinicSort =
  | 'action'
  | 'name'
  | 'situation'
  | 'cycle'
  | 'seats'
  | 'createdAt'
  | 'lastActivityAt';

export interface ClinicsQuery {
  situation?: ClinicSituation;
  cycle?: BillingCycle;
  search?: string;
  sort: ClinicSort;
  dir: 'asc' | 'desc';
  limit: number;
}

export interface ClinicMember {
  id: string;
  name: string;
  photo: PersonPhoto | null;
  email: string;
  role: ClinicRole;
  isHolder: boolean;
  alsoAttends: boolean;
  takesSeat: boolean;
  isActive: boolean;
  /** O acesso de suporte pode ver como ela. */
  canBeViewed: boolean;
  twoFactorEnabled: boolean;
  lastAccessAt: string | null;
  deactivatedAt: string | null;
  /** O e-mail novo que espera a confirmação. */
  pendingEmail: string | null;
}

export interface ClinicInvite {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
  alsoAttends: boolean;
  takesSeat: boolean;
  sentAt: string;
  expiresAt: string;
  isExpired: boolean;
}

/** A versão em vigor de um documento e quem a aceitou. */
export interface ClinicLegal {
  kind: DocumentKind;
  version: number;
  effectiveAt: string;
  people: {
    memberId: string;
    name: string;
    role: ClinicRole;
    isHolder: boolean;
    acceptedAt: string | null;
  }[];
}

export type HistoryAction =
  | 'clinic.created'
  | 'clinic.trial_started'
  | 'clinic.blocked'
  | 'clinic.unblocked'
  | 'clinic.trial_extended'
  | 'clinic.seats_changed'
  | 'clinic.read_only'
  | 'clinic.price_changed'
  | 'clinic.holder_invite_resent'
  | 'clinic.holder_invite_updated'
  | 'team.invite_declined'
  | 'team.invite_requested'
  | 'team.email_change_requested'
  | 'account.email_changed'
  | 'account.email_change_refused'
  | 'team.two_factor_disabled'
  | 'ownership.accepted';

export interface HistoryItem {
  id: string;
  at: string;
  action: HistoryAction;
  /** Vazio: foi o sistema. */
  actorName: string | null;
  byPlatform: boolean;
  /** A pessoa de quem se fala. */
  subjectName: string | null;
  reason: string | null;
  details: Record<string, unknown>;
}

export interface ClinicDetail extends ClinicSummary {
  createdByName: string | null;
  baseCents: number | null;
  seatCents: number | null;
  priceTableNumber: number | null;
  trialStartedAt: string | null;
  seatHolders: { name: string; kind: 'member' | 'invite' }[];
  lastSeatChange: {
    at: string;
    from: number;
    to: number;
    byName: string;
    byPlatform: boolean;
  } | null;
  /** Outra tabela marcada para esta clínica. */
  priceChange: {
    tableNumber: number;
    appliesAt: string;
    monthlyCents: number;
    baseCents: number;
    seatCents: number;
  } | null;
  members: ClinicMember[];
  /** Sem o de quem vai ser titular. */
  invites: ClinicInvite[];
  legal: ClinicLegal[];
  history: HistoryItem[];
  /** O que dá para fazer agora. A API confere de novo. */
  can: {
    block: boolean;
    unblock: boolean;
    extendTrial: boolean;
    changeSeats: boolean;
  };
}

/** O link só vem logo depois de criar ou de reenviar. */
export interface ClinicWithLink {
  clinic: ClinicDetail;
  inviteLink: string;
}

export interface NewClinic {
  name: string;
  type: ClinicType;
  holderName: string;
  holderEmail: string;
  seats: number;
  cycle: BillingCycle;
}

export type TrialExtension = { reason: string } & (
  { days: 3 | 7 | 14 } | { until: string }
);

export interface EmailChangeRequest {
  newEmail: string;
  identity: IdentityProof;
  reason: string;
  password: string;
}

/** O tamanho do motivo, da explicação e da observação. */
export const MAX_REASON = 500;

export const CLINICS_KEY = ['platform', 'clinics'];
export const clinicKey = (id: string) => ['platform', 'clinic', id];

const clinic = (id: string) => `/platform/clinics/${encodeURIComponent(id)}`;
const member = (id: string, memberId: string) =>
  `${clinic(id)}/members/${encodeURIComponent(memberId)}`;

/** As clínicas, para a equipe da plataforma. As ações são só do super admin. */
export const clinicsApi = {
  list: (query: ClinicsQuery, signal?: AbortSignal) =>
    api.get<ClinicsList>('/platform/clinics', { params: query, signal }),
  detail: (id: string, signal?: AbortSignal) =>
    api.get<ClinicDetail>(clinic(id), { signal }),
  create: (input: NewClinic) =>
    api.post<ClinicWithLink>('/platform/clinics', input),
  resendInvite: (id: string) =>
    api.post<ClinicWithLink>(`${clinic(id)}/holder-invite/resend`),
  /** O link vem vazio quando só o nome mudou. */
  updateInvite: (
    id: string,
    changes: { name: string; email: string; password: string },
  ) =>
    api.patch<{ clinic: ClinicDetail; inviteLink: string | null }>(
      `${clinic(id)}/holder-invite`,
      changes,
    ),
  block: (
    id: string,
    input: { kind: BlockKind; reason: string; password: string },
  ) => api.post<ClinicDetail>(`${clinic(id)}/block`, input),
  unblock: (id: string, note?: string) =>
    api.post<ClinicDetail>(`${clinic(id)}/unblock`, note ? { note } : {}),
  extendTrial: (id: string, input: TrialExtension) =>
    api.post<ClinicDetail>(`${clinic(id)}/extend-trial`, input),
  changeSeats: (
    id: string,
    input: { seats: number; currentSeats: number; reason: string },
  ) => api.post<ClinicDetail>(`${clinic(id)}/seats`, input),
  changeEmail: (id: string, memberId: string, input: EmailChangeRequest) =>
    api.post<ClinicDetail>(`${member(id, memberId)}/email`, input),
  disableTwoFactor: (
    id: string,
    memberId: string,
    input: Omit<EmailChangeRequest, 'newEmail'>,
  ) =>
    api.post<ClinicDetail>(`${member(id, memberId)}/two-factor/disable`, input),
};

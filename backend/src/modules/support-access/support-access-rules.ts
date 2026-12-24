import type { ClinicRole, SupportEndReason } from '@prisma/client';

const MINUTE_MS = 60_000;
/** Quanto dura um acesso, e cada renovação. */
export const SUPPORT_ACCESS_MS = 15 * MINUTE_MS;
/** Quanto duram as alterações liberadas. */
export const SUPPORT_UNLOCK_MS = 5 * MINUTE_MS;
/** Depois do fim do tempo, quanto a renovação espera. */
export const SUPPORT_RENEW_MS = 5 * MINUTE_MS;

/** O último instante para renovar. Depois dele, o acesso terminou. */
export const renewUntil = (expiresAt: Date): Date =>
  new Date(expiresAt.getTime() + SUPPORT_RENEW_MS);

/** Quando o acesso terminou. A espera pela renovação não conta. */
export const endOf = (expiresAt: Date, now: Date): Date =>
  expiresAt < now ? expiresAt : now;

export interface ViewedPerson {
  name: string;
  role: ClinicRole;
  isHolder: boolean;
}

const ROLE_LABEL: Record<ClinicRole, string> = {
  OWNER: 'Dono(a)',
  RECEPTION: 'Recepção',
  PROFESSIONAL: 'Profissional',
};

const named = ({ name, role, isHolder }: ViewedPerson) =>
  `${name} (${ROLE_LABEL[role]}${isHolder ? ' titular' : ''})`;

/** "A", "A e B", "A, B e C", sem repetir quem foi visto duas vezes. */
const listed = (people: readonly ViewedPerson[]) => {
  const names = [...new Set(people.map(named))];
  const last = names.pop() ?? '';
  return names.length > 0 ? `${names.join(', ')} e ${last}` : last;
};

/** Com um ponto só no fim, mesmo que o motivo já tenha o dele. */
const because = (reason: string) =>
  `Motivo: ${reason}${/[.!?…]$/.test(reason) ? '' : '.'}`;

export const minutesBetween = (start: Date, end: Date): number =>
  Math.round(Math.max(0, end.getTime() - start.getTime()) / MINUTE_MS);

const lasted = (minutes: number) =>
  minutes < 1 ? 'menos de 1 min' : `${minutes} min`;

interface NoticeOf {
  staffName: string;
  reason: string;
}

export const startedText = (
  { staffName, reason }: NoticeOf,
  viewed: ViewedPerson,
) => ({
  title: 'Acesso de suporte iniciado',
  body: `${staffName}, do suporte da DaskClinic, entrou vendo como ${named(viewed)}. ${because(reason)}`,
});

export const endedText = (
  { staffName, reason }: NoticeOf,
  viewed: readonly ViewedPerson[],
  { minutes, wasUnlocked }: { minutes: number; wasUnlocked: boolean },
) => ({
  title: 'Acesso de suporte encerrado',
  body: `${staffName}, do suporte da DaskClinic, terminou o acesso em que via como ${listed(viewed)}. Durou ${lasted(minutes)}, ${wasUnlocked ? 'com alterações liberadas' : 'só leitura'}. ${because(reason)}`,
});

/** O que fecha um acesso sem ninguém clicar em "Encerrar". */
export function endOfAccess(
  access: {
    expiresAt: Date;
    staffIsActive: boolean;
    memberIsActive: boolean;
    hasSession: boolean;
  },
  now: Date,
): SupportEndReason | null {
  if (renewUntil(access.expiresAt) <= now) return 'EXPIRED';
  if (!access.memberIsActive) return 'MEMBER_GONE';
  if (!access.staffIsActive || !access.hasSession) return 'SESSION_ENDED';
  return null;
}

import { vi } from 'vitest';
import type { SessionView, SupportView } from '@/lib/session/session-api';
import type { OngoingAccess, PastAccess } from '@/lib/support/support-api';
import { SESSIONS } from './sessions';
import type { SessionName } from './sessions';

export const supportView = (
  changes: Partial<SupportView> = {},
): SupportView => ({
  accessId: 'a1',
  clinicId: 'clinica-modelo',
  staffName: 'Bruno Teixeira',
  staffRole: 'SUPER_ADMIN',
  reason: 'Conferir a agenda',
  usedSeconds: 180,
  secondsLeft: 720,
  renewSecondsLeft: 1020,
  unlockedSecondsLeft: 0,
  wasUnlocked: false,
  canUnlock: true,
  ...changes,
});

/** Alguém da clínica, visto pelo suporte. */
export const viewedSession = (
  as: SessionName = 'ana',
  support: Partial<SupportView> = {},
  changes: Partial<SessionView> = {},
): SessionView => ({
  ...SESSIONS[as],
  support: supportView(support),
  ...changes,
});

export const ongoingAccess = (
  changes: Partial<OngoingAccess> = {},
): OngoingAccess => ({
  id: 'o1',
  staffName: 'Júlia Ramos',
  isMine: false,
  clinicId: 'renova',
  clinicName: 'Clínica Renova',
  viewed: { name: 'Patrícia Gomes', role: 'RECEPTION', isHolder: false },
  startedAt: '2026-12-24T11:40:00.000Z',
  secondsLeft: 540,
  isUnlocked: false,
  reason: 'Dúvida na agenda',
  ...changes,
});

export const pastAccess = (changes: Partial<PastAccess> = {}): PastAccess => ({
  id: 'p1',
  staffName: 'Júlia Ramos',
  startedAt: '2026-12-04T15:00:00.000Z',
  minutes: 12,
  viewed: [{ name: 'Fernanda Lopes', role: 'RECEPTION', isHolder: false }],
  wasUnlocked: false,
  reason: 'Conferir um encaixe',
  ...changes,
});

/** A faixa mede a própria altura, e o jsdom não mede nada. */
export function stubResizeObserver() {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
}

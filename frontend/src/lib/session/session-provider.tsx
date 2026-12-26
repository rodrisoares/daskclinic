import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api/api-error';
import { listenToSession, setCsrfToken } from '@/lib/api/session-link';
import { isLegalPath } from '@/lib/legal/legal-documents';
import { ENTRY, PENDING_PATHS } from '@/lib/navigation/entry-paths';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { clinicPath } from '@/lib/platform/paths';
import { readStorage, writeStorage } from '@/lib/storage';
import { toPerson } from './person';
import { SessionContext } from './session';
import { hasSignedInMark, setSignedInMark } from './signed-in-mark';
import type { SessionStatus, SwitchedElsewhere } from './session';
import { authApi } from './session-api';
import type { SessionView } from './session-api';

/** Muda a cada entrada, saída e troca de clínica, para as outras abas saberem. */
export const SESSION_SIGNAL_KEY = 'daskclinic:session-signal';
/** De volta à aba depois deste tempo, a sessão é conferida de novo. */
const RECHECK_AFTER_MS = 60_000;

const signalOtherTabs = () =>
  writeStorage(SESSION_SIGNAL_KEY, crypto.randomUUID());

const hasEnded = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 401;

interface State {
  status: SessionStatus;
  session: SessionView | null;
  /** De quem era a sessão que terminou, e a tela em que a pessoa estava. */
  ended: {
    userId: string;
    clinicId: string | null;
    path: string | null;
  } | null;
  switchedElsewhere: SwitchedElsewhere | null;
  receivedAt: number;
}

const OUT: State = {
  status: 'out',
  session: null,
  ended: null,
  switchedElsewhere: null,
  receivedAt: 0,
};

/**
 * No acesso de suporte, o tema, o menu e o modo da lista não vão para conta
 * nenhuma: a escolha vale enquanto a página estiver aberta.
 */
function withLocalChoices(
  session: SessionView,
  before: SessionView | null,
): SessionView {
  const isSame =
    session.support !== null &&
    before?.support?.accessId === session.support.accessId &&
    before.user.id === session.user.id;
  if (!isSame) return session;
  const { theme, sidebarCollapsed, teamView, servicesView, patientsView } =
    before.user;
  return {
    ...session,
    user: {
      ...session.user,
      theme,
      sidebarCollapsed,
      teamView,
      servicesView,
      patientsView,
    },
  };
}

const entered = (session: SessionView, previous: State): State => ({
  status: 'in',
  session: withLocalChoices(session, previous.session),
  receivedAt: Date.now(),
  // Outra pessoa não herda a tela de quem estava antes.
  ended: previous.ended?.userId === session.user.id ? previous.ended : null,
  switchedElsewhere: null,
});

/** A sessão que a API contou agora, comparada com a que esta aba tinha. */
function synced(session: SessionView, previous: State): State {
  const next = entered(session, previous);
  const before = previous.session;
  if (!before) return next;
  if (before.user.id !== session.user.id) {
    return { ...next, switchedElsewhere: { clinicName: null } };
  }
  if (
    before.activeClinicId === null ||
    before.activeClinicId === session.activeClinicId
  ) {
    return { ...next, switchedElsewhere: previous.switchedElsewhere };
  }
  const clinic = session.clinics.find(
    ({ id }) => id === session.activeClinicId,
  );
  return { ...next, switchedElsewhere: { clinicName: clinic?.name ?? null } };
}

function destinationOf({ session, ended }: State): string {
  if (!session) return ENTRY.login;
  const { pending, supportEnded } = session;
  if (pending === 'SUPPORT_ENDED' && supportEnded) {
    return clinicPath(supportEnded.clinicId);
  }
  if (pending && pending !== 'SUPPORT_TIME_UP' && pending !== 'SUPPORT_ENDED') {
    return PENDING_PATHS[pending];
  }
  if (
    ended?.path &&
    ended.userId === session.user.id &&
    ended.clinicId === session.activeClinicId
  ) {
    return ended.path;
  }
  return PROFILE_MENUS[toPerson(session).profile].home;
}

interface SessionProviderProps {
  /** Nos testes, a sessão já lida. Sem ela, a página pergunta à API ao abrir. */
  initialSession?: SessionView | null;
  children: ReactNode;
}

/** Quem está no sistema, pela sessão da API, igual em todas as abas. */
export function SessionProvider({
  initialSession,
  children,
}: SessionProviderProps) {
  const [state, setState] = useState<State>(() => {
    if (initialSession === undefined) return { ...OUT, status: 'loading' };
    return initialSession ? entered(initialSession, OUT) : OUT;
  });
  const { session } = state;
  const checkedAt = useRef(0);
  /** Sobe a cada mudança feita aqui: uma leitura mais antiga é descartada. */
  const version = useRef(0);
  /**
   * A abertura da página, até a sessão chegar. Quem abre só o texto de um
   * documento, em outra aba, não está abrindo o sistema.
   */
  const isOpening = useRef(initialSession === undefined);

  // Antes de qualquer pedido das telas de dentro, que rodam os efeitos primeiro.
  setCsrfToken(session?.csrfToken ?? '');

  const change = useCallback((next: (previous: State) => State) => {
    version.current += 1;
    setState(next);
  }, []);

  const end = useCallback(() => {
    change((previous) => {
      if (previous.status === 'loading' || previous.status === 'error') {
        return OUT;
      }
      if (!previous.session) return previous;
      const { user, activeClinicId } = previous.session;
      return {
        ...OUT,
        ended: { userId: user.id, clinicId: activeClinicId, path: null },
      };
    });
  }, [change]);

  const reload = useCallback(async (required = false) => {
    checkedAt.current = Date.now();
    const started = version.current;
    try {
      const opening =
        isOpening.current && !isLegalPath(window.location.pathname);
      const next = await authApi.session(opening);
      if (opening) isOpening.current = false;
      if (started !== version.current) return;
      setState((previous) => synced(next, previous));
    } catch (error) {
      // O fim da sessão já chegou pelo cliente da API.
      if (hasEnded(error)) return;
      // Sem conexão, quem está dentro continua: só a abertura mostra o erro, e
      // só a quem estava conectado. Os outros vão ao login.
      const isExpected = required || hasSignedInMark();
      setState((previous) =>
        previous.status === 'loading' || required
          ? isExpected
            ? { ...OUT, status: 'error' }
            : OUT
          : previous,
      );
    }
  }, []);

  useEffect(
    () => listenToSession({ onEnded: end, onStale: () => void reload() }),
    [end, reload],
  );

  const booted = useRef(initialSession !== undefined);
  const opening = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (booted.current) {
      checkedAt.current ||= Date.now();
      return;
    }
    booted.current = true;
    opening.current = reload();
  }, [reload]);

  // A cada leitura da sessão, a marca se renova junto com ela.
  useEffect(() => {
    if (state.status === 'in') setSignedInMark(true);
    if (state.status === 'out') setSignedInMark(false);
  }, [state.status, session]);

  // A outra aba avisa pelo armazenamento. Uma aba escondida espera a pessoa
  // voltar a ela, para o aviso não passar sem ninguém ver.
  useEffect(() => {
    let seen = readStorage(SESSION_SIGNAL_KEY);
    const check = () => {
      if (document.visibilityState === 'hidden') return;
      const signal = readStorage(SESSION_SIGNAL_KEY);
      const changed = signal !== seen;
      seen = signal;
      if (changed || Date.now() - checkedAt.current >= RECHECK_AFTER_MS) {
        void reload();
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_SIGNAL_KEY) check();
    };
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', check);
    };
  }, [reload]);

  const actions = useMemo(() => {
    const signedIn = (next: SessionView, path?: string) => {
      isOpening.current = false;
      change((previous) => {
        const state = entered(next, previous);
        if (!path) return state;
        const { user, activeClinicId } = next;
        return {
          ...state,
          ended: { userId: user.id, clinicId: activeClinicId, path },
        };
      });
      checkedAt.current = Date.now();
      signalOtherTabs();
    };
    const refreshed = (next: SessionView) => {
      change((previous) => synced(next, previous));
      checkedAt.current = Date.now();
      signalOtherTabs();
    };
    const forget = () => {
      change(() => OUT);
      signalOtherTabs();
    };
    return {
      reload,
      opened: () => opening.current,
      signedIn,
      refreshed,
      legalAccepted: async () => {
        await reload(true);
        signalOtherTabs();
      },
      patchUser: (changes: Partial<SessionView['user']>) =>
        change((previous) =>
          previous.session
            ? {
                ...previous,
                session: {
                  ...previous.session,
                  user: { ...previous.session.user, ...changes },
                },
              }
            : previous,
        ),
      forget,
      signOut: async () => {
        await authApi.logout();
        forget();
      },
      selectClinic: async (clinicId: string) => {
        const next = await authApi.selectClinic(clinicId);
        signedIn(next);
        return next;
      },
      rememberScreen: (path: string) =>
        setState((previous) =>
          previous.ended && !previous.ended.path
            ? { ...previous, ended: { ...previous.ended, path } }
            : previous,
        ),
      settle: () =>
        setState((previous) =>
          previous.ended || previous.switchedElsewhere
            ? { ...previous, ended: null, switchedElsewhere: null }
            : previous,
        ),
    };
  }, [change, reload]);

  const value = useMemo(() => {
    const person = session && toPerson(session);
    return {
      ...actions,
      status: state.status,
      session,
      person,
      clinic:
        person?.clinics.find(({ id }) => id === session?.activeClinicId) ??
        null,
      receivedAt: state.receivedAt,
      endedWhileOpen: state.ended !== null,
      destination: destinationOf(state),
      switchedElsewhere: state.switchedElsewhere,
    };
  }, [actions, session, state]);

  return <SessionContext value={value}>{children}</SessionContext>;
}

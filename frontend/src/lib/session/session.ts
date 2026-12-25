import { createContext, useContext } from 'react';
import type { ProfileKey } from '@/lib/navigation/profile-menus';
import type { SessionView } from './session-api';

/** As cores de avatar das telas. */
export type AvatarColor =
  'rosa' | 'azul' | 'verde' | 'lilas' | 'laranja' | 'cinza' | 'agua';

/** As cores do quadrado com as iniciais da clínica. */
export type ClinicColor = 'azul' | 'verde' | 'roxo';

export interface Clinic {
  id: string;
  name: string;
  /** O papel da pessoa nesta clínica, como aparece no seletor. */
  role: string;
  initials: string;
  color: ClinicColor;
  /** O fuso das datas dela, como "America/Sao_Paulo". */
  timezone: string;
  lastAccessAt: string | null;
}

export interface Person {
  id: string;
  name: string;
  initials: string;
  color: AvatarColor;
  /** O endereço da foto, ou `null`. */
  photo: string | null;
  profile: ProfileKey;
  /** O papel, no pé do menu. */
  role: string;
  /** A linha embaixo do nome, na lista do avatar. */
  accountLine: string;
  /** O nome, com o papel e a clínica, no topo das telas de entrada. */
  entryLine: string;
  /** Vazia para a equipe da plataforma. */
  clinics: Clinic[];
}

/** `loading` e `error` só existem na abertura da página. */
export type SessionStatus = 'loading' | 'error' | 'out' | 'in';

export interface SwitchedElsewhere {
  /** A clínica nova. `null` quando quem mudou foi a pessoa. */
  clinicName: string | null;
}

export interface SessionContextValue {
  status: SessionStatus;
  /** O que a API contou de quem entrou, ou `null` fora do sistema. */
  session: SessionView | null;
  person: Person | null;
  clinic: Clinic | null;
  /** Quando a sessão chegou: os prazos dela contam daqui. */
  receivedAt: number;
  /**
   * Lê a sessão de novo na API. Com `required`, uma falha abre a tela de erro,
   * porque a anterior já não vale.
   */
  reload: (required?: boolean) => Promise<void>;
  /**
   * Espera a leitura da abertura. O login já aparece durante ela, e a recusa que
   * chegasse depois de entrar apagaria a sessão nova.
   */
  opened: () => Promise<void>;
  /**
   * Quem acabou de provar quem é, ou a sessão que passou a ser de outra pessoa.
   * Com `path`, a primeira tela é essa, e não o Início.
   */
  signedIn: (session: SessionView, path?: string) => void;
  /** A própria pessoa mudou a conta, e a API devolveu a sessão já mudada. */
  refreshed: (session: SessionView) => void;
  /** Tudo aceito: lê a sessão de novo, aqui e nas outras abas. */
  legalAccepted: () => Promise<void>;
  /** Uma preferência que a API já guardou, sem ler a sessão de novo. */
  patchUser: (changes: Partial<SessionView['user']>) => void;
  /** Sai. Uma falha de conexão deixa a pessoa dentro. */
  signOut: () => Promise<void>;
  /** A sessão acabou por uma ação da própria pessoa, sem o aviso. */
  forget: () => void;
  selectClinic: (clinicId: string) => Promise<SessionView>;
  /** A sessão terminou com o sistema aberto. */
  endedWhileOpen: boolean;
  /** Guarda a tela em que a pessoa estava quando a sessão terminou. */
  rememberScreen: (path: string) => void;
  /** Esquece o aviso e a tela guardada, já com a pessoa dentro. */
  settle: () => void;
  /** Para onde ir agora. */
  destination: string;
  /** A pessoa ou a clínica mudou em outra aba, até esta ir ao Início. */
  switchedElsewhere: SwitchedElsewhere | null;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession precisa do SessionProvider.');
  return value;
}

/** A pessoa das telas internas, que só abrem com alguém no sistema. */
export function usePerson(): Person {
  const { person } = useSession();
  if (!person) throw new Error('Esta tela precisa de uma pessoa no sistema.');
  return person;
}

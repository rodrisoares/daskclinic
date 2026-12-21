import { createContext, useContext } from 'react';
import type { ProfileKey } from '@/lib/navigation/profile-menus';

/** As cores de avatar das telas. */
export type AvatarColor =
  'rosa' | 'azul' | 'verde' | 'lilas' | 'laranja' | 'cinza' | 'agua';

export interface Clinic {
  id: string;
  name: string;
  /** O papel da pessoa nesta clínica, como aparece no seletor. */
  role: string;
}

export interface Person {
  id: string;
  name: string;
  initials: string;
  color: AvatarColor;
  profile: ProfileKey;
  /** O papel, no pé do menu. */
  role: string;
  /** A linha embaixo do nome, na lista do avatar. */
  accountLine: string;
  /** Vazia para a equipe da plataforma. */
  clinics: Clinic[];
}

export interface SessionContextValue {
  /** Quem está usando o sistema, ou `null` fora dele. */
  person: Person | null;
  clinic: Clinic | null;
  selectClinic: (clinicId: string) => void;
  /** As pessoas fictícias da página de entrada. Vazia fora do desenvolvimento. */
  demoPeople: Person[];
  enterAs: (personId: string) => void;
  signOut: () => void;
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

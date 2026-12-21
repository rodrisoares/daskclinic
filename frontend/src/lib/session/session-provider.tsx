import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { readStorage, writeStorage } from '@/lib/storage';
import { SessionContext } from './session';
import type { Person } from './session';

const PERSON_KEY = 'daskclinic:demo-person';
const clinicKey = (personId: string) => `daskclinic:clinic:${personId}`;

function currentClinic(person: Person | undefined, clinicId: string | null) {
  return (
    person?.clinics.find((clinic) => clinic.id === clinicId) ??
    person?.clinics[0] ??
    null
  );
}

/**
 * Quem está no sistema. Enquanto não há login, a pessoa é uma das fictícias, que
 * só existem em desenvolvimento. Sem elas, ninguém entra.
 */
export function SessionProvider({
  demoPeople,
  children,
}: {
  demoPeople: Person[];
  children: ReactNode;
}) {
  const [personId, setPersonId] = useState(() => readStorage(PERSON_KEY));
  const person = demoPeople.find((item) => item.id === personId);
  const [clinicId, setClinicId] = useState(() =>
    person ? readStorage(clinicKey(person.id)) : null,
  );

  const value = useMemo(
    () => ({
      person: person ?? null,
      clinic: currentClinic(person, clinicId),
      selectClinic: (id: string) => {
        if (!person) return;
        writeStorage(clinicKey(person.id), id);
        setClinicId(id);
      },
      demoPeople,
      enterAs: (id: string) => {
        writeStorage(PERSON_KEY, id);
        setClinicId(readStorage(clinicKey(id)));
        setPersonId(id);
      },
      signOut: () => {
        writeStorage(PERSON_KEY, null);
        setPersonId(null);
      },
    }),
    [person, clinicId, demoPeople],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}

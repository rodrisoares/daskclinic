import { createContext, useContext } from 'react';
import type { ClinicSituation } from '@/lib/session/session-api';

/** Dá para ver, mas não para criar nem alterar. */
export const isReadOnlySituation = (situation?: ClinicSituation): boolean =>
  situation === 'READ_ONLY' || situation === 'CANCELED';

interface ReadOnlyValue {
  isReadOnly: boolean;
  /** Abre a janela que diz por que não dá e o que continua funcionando. */
  explain: () => void;
}

export const ReadOnlyContext = createContext<ReadOnlyValue>({
  isReadOnly: false,
  explain: () => undefined,
});

/** Se a clínica aberta está parada. Quem recusa de verdade é a API. */
export const useReadOnly = (): ReadOnlyValue => useContext(ReadOnlyContext);

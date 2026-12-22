import { useEffect, useState } from 'react';
import {
  prepareClientError,
  sendClientError,
} from '@/lib/errors/client-errors';
import type { ClientErrorKind } from '@/lib/errors/client-errors';

/** Manda o erro que derrubou a tela. Devolve o código e o horário dele. */
export function useCrashReport(error: unknown, kind: ClientErrorKind) {
  const [crash] = useState(() => ({
    report: prepareClientError(error, kind),
    at: new Date(),
  }));
  useEffect(() => sendClientError(crash.report), [crash]);
  return { code: crash.report?.code ?? null, at: crash.at };
}

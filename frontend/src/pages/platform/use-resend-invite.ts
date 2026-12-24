import { useState } from 'react';
import { useNotify } from '@/hooks/use-notify';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { ApiError } from '@/lib/api/api-error';
import { clinicsApi } from '@/lib/platform/clinics-api';
import type { ClinicDetail, ClinicWithLink } from '@/lib/platform/clinics-api';
import { platformDate } from '@/lib/platform/platform-days';
import { useClinicAction } from '@/lib/platform/use-platform';

/** O reenvio do convite, com a espera entre um e outro. */
export function useResendInvite(clinic: ClinicDetail) {
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const [working, setWorking] = useState(false);
  const { id, resendInSeconds } = clinic.holderInvite ?? {
    id: '',
    resendInSeconds: 0,
  };
  const sentAt = clinic.holderInvite?.sentAt ?? '';
  const waitOf = (seconds: number) => Date.now() + seconds * 1000;
  const [wait, setWait] = useState(() => ({
    of: `${id}:${sentAt}:${resendInSeconds}`,
    until: waitOf(resendInSeconds),
  }));
  // A clínica foi buscada de novo: vale a espera que a API contou.
  const current = `${id}:${sentAt}:${resendInSeconds}`;
  if (wait.of !== current) {
    setWait({ of: current, until: waitOf(resendInSeconds) });
  }
  const left = useSecondsLeft(wait.until);

  const resend = async (): Promise<ClinicWithLink | null> => {
    if (working || left > 0) return null;
    setWorking(true);
    try {
      const answer = await run(() => clinicsApi.resendInvite(clinic.id));
      const { holderInvite } = answer.clinic;
      notify.success(
        `Convite reenviado${holderInvite ? ` para ${holderInvite.email}, vale até ${platformDate(holderInvite.expiresAt)}` : ''}. O link anterior parou de funcionar.`,
      );
      return answer;
    } catch (error) {
      const details = error instanceof ApiError ? error.details : null;
      const retry = (details as { retryInSeconds?: number } | null)
        ?.retryInSeconds;
      if (retry) setWait((before) => ({ ...before, until: waitOf(retry) }));
      notify.apiError(error);
      return null;
    } finally {
      setWorking(false);
    }
  };
  return { resend, working, left };
}

/** "Reenviar em 42 s", e em minutos quando a espera é longa. */
export const resendLabel = (left: number): string =>
  left === 0
    ? 'Reenviar o convite'
    : left < 60
      ? `Reenviar em ${left} s`
      : `Reenviar em ${Math.round(left / 60)} min`;

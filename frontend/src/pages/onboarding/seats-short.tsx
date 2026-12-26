import { useState } from 'react';
import { Icon } from '@/components/icon';
import { FieldError } from '@/components/form/field';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import type {
  OnboardingSeats,
  OnboardingView,
} from '@/lib/onboarding/onboarding-api';
import { onboardingApi } from '@/lib/onboarding/onboarding-api';
import { costText } from '@/lib/onboarding/onboarding-drafts';
import { seatsText } from '@/lib/plan/plan-prices';
import { subscriptionApi } from '@/lib/subscription/subscription-api';
import type { SaveOnboarding } from './wizard';

/** Faltam vagas: quanto custa aumentar, e o botão que aumenta ali mesmo. */
export function SeatsShort({
  seats,
  needed,
  reason,
  error,
  save,
  refetch,
}: {
  seats: OnboardingSeats;
  /** Quantas vagas a clínica precisa ter. */
  needed: number;
  reason: string;
  /** O que falta fazer, depois de tentar continuar. */
  error?: string;
  save: SaveOnboarding;
  refetch: () => void;
}) {
  const notify = useNotify();
  const [working, setWorking] = useState(false);
  const missing = needed - seats.total;

  const increase = async () => {
    setWorking(true);
    try {
      await save(async (): Promise<OnboardingView> => {
        await subscriptionApi.changeSeats({
          ...{ seats: needed, currentSeats: seats.total, release: [] },
        });
        return onboardingApi.view();
      });
      notify.success(
        `Agora a clínica tem ${seatsText(needed)}.${seats.isTrial ? ' Sem custo no teste.' : ''}`,
      );
    } catch (reason) {
      notify.apiError(reason);
      // As vagas podem ter mudado em outra aba.
      refetch();
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-warning-soft-border bg-warning-soft px-3.5 py-3 text-sm leading-normal text-warning-soft-text">
      <Icon name="alert" size={18} strokeWidth={2} className="mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <span>
          <strong className="font-semibold">
            {missing === 1 ? 'Falta 1 vaga.' : `Faltam ${missing} vagas.`}
          </strong>{' '}
          {reason}
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button
            size="md"
            className="max-md:h-11"
            loading={working}
            loadingText="Aumentando..."
            onClick={() => void increase()}
          >
            <Icon name="plus" size={16} strokeWidth={2} />
            Aumentar para {seatsText(needed)}
          </Button>
          <span className="min-w-0 flex-1 basis-56 text-[13px] leading-[1.45]">
            {costText(seats, needed)}
          </span>
        </div>
        <FieldError id="vagas-error" message={error} />
      </div>
    </div>
  );
}

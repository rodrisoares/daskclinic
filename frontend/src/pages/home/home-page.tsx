import type { ReactNode } from 'react';
import { PlanNoticeCard } from '@/components/subscription/plan-notice-card';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { errorMessage } from '@/lib/api/api-error';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';
import { planNotice } from '@/lib/subscription/plan-notice';
import {
  subscriptionApi,
  type SubscriptionView,
} from '@/lib/subscription/subscription-api';
import {
  useSubscription,
  useSubscriptionAction,
} from '@/lib/subscription/use-subscription';
import { OwnerCards, ProfessionalCards, ReceptionCards } from './home-cards';
import { HomeHeader } from './home-parts';

/** O quadro da assinatura, quando há algo a avisar. */
function SubscriptionNotice({
  clinic,
  data,
}: {
  clinic: SessionClinic;
  data: SubscriptionView;
}) {
  const now = useNow();
  const notify = useNotify();
  const run = useSubscriptionAction();
  const notice = planNotice(data, {
    clinicName: clinic.name,
    timeZone: clinic.timezone,
    now,
  });
  if (!notice) return null;
  return (
    <PlanNoticeCard
      notice={notice}
      situation={data.situation}
      dismissed={data.isTrialNoticeDismissed}
      onDismiss={async (dismissed) => {
        try {
          await run(() => subscriptionApi.setTrialNotice(dismissed));
          if (dismissed && notice.dismiss) {
            notify.success(
              `Aviso dispensado até ${notice.dismiss.until}. Sem pagamento, ele volta e fica fixo.`,
            );
          }
        } catch (error) {
          notify.apiError(error);
        }
      }}
    />
  );
}

/** O quadro da assinatura e os cartões. Em dia, a assinatura nem é buscada. */
function OwnerHome({ clinic }: { clinic: SessionClinic }) {
  const isDue = clinic.situation !== 'ACTIVE';
  const { data, error, isError, isFetching, refetch } = useSubscription(isDue);
  let top: ReactNode = null;
  if (isDue && data) {
    top = <SubscriptionNotice clinic={clinic} data={data} />;
  } else if (isDue && isError) {
    top = (
      <div className="rounded-xl border border-surface-border bg-surface">
        <ErrorState
          description={errorMessage(error)}
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      </div>
    );
  } else if (isDue) {
    // O quadro muda de altura com a situação: nada aparece antes dele.
    return (
      <>
        <LoadingLabel />
        <Skeleton className="h-72 rounded-2xl" />
      </>
    );
  }
  return (
    <>
      {top}
      <OwnerCards clinic={clinic} />
    </>
  );
}

const HOMES = {
  OWNER: OwnerHome,
  RECEPTION: ReceptionCards,
  PROFESSIONAL: ProfessionalCards,
};

/** O Início das telas da clínica, uma versão para cada papel. */
export function HomePage() {
  const clinic = activeClinicOf(useSession().session);
  if (!clinic) return null;
  const Home = HOMES[clinic.role];
  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <HomeHeader clinic={clinic} />
      <Home clinic={clinic} />
    </div>
  );
}

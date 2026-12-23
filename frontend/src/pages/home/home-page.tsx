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
import { subscriptionApi } from '@/lib/subscription/subscription-api';
import {
  useSubscription,
  useSubscriptionAction,
} from '@/lib/subscription/use-subscription';
import { PlaceholderPage } from '@/pages/placeholder-page';

/** O Início de quem é dono de uma clínica com algo a avisar da assinatura. */
function OwnerHome({ clinic }: { clinic: SessionClinic }) {
  const now = useNow();
  const notify = useNotify();
  const query = useSubscription();
  const run = useSubscriptionAction();
  const { data } = query;

  if (!data && query.isError) {
    return (
      <PlaceholderPage
        top={
          <div className="rounded-xl border border-surface-border bg-surface">
            <ErrorState
              description={errorMessage(query.error)}
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          </div>
        }
      />
    );
  }
  // O quadro muda de altura com a situação: nada aparece antes dele.
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <LoadingLabel />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const notice = planNotice(data, {
    clinicName: clinic.name,
    timeZone: clinic.timezone,
    now,
  });
  return (
    <PlaceholderPage
      top={
        notice && (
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
        )
      }
    />
  );
}

/** O Início das telas da clínica. */
export function HomePage() {
  const clinic = activeClinicOf(useSession().session);
  return clinic?.role === 'OWNER' && clinic.situation !== 'ACTIVE' ? (
    <OwnerHome clinic={clinic} />
  ) : (
    <PlaceholderPage />
  );
}

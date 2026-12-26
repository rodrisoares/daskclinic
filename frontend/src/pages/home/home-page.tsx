import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { PlanNoticeCard } from '@/components/subscription/plan-notice-card';
import { WriteButton } from '@/components/subscription/write-button';
import { ErrorState } from '@/components/ui/screen-state';
import { SectionCard } from '@/components/ui/section-card';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { errorMessage } from '@/lib/api/api-error';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { LAST_STEP, STEP_NAMES } from '@/lib/onboarding/onboarding-drafts';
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

/** O passo a passo inicial que ficou pela metade. */
function OnboardingCard({ step }: { step: number }) {
  const navigate = useNavigate();
  return (
    <SectionCard
      icon="checklist"
      title="Continue de onde parou"
      subtitle={`Passo ${step} de ${LAST_STEP} · ${STEP_NAMES[step - 1]}`}
      actionBelow
      action={
        <WriteButton
          closedInSupport
          size="md"
          className="max-md:h-11 max-md:w-full"
          onClick={() => void navigate(ENTRY.onboarding)}
        >
          Continuar
        </WriteButton>
      }
    >
      <p className="text-sm leading-[1.45] text-label">
        Termine o passo a passo para deixar a clínica pronta. O que você já
        preencheu está salvo.
      </p>
    </SectionCard>
  );
}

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
  const { session } = useSession();
  const clinic = activeClinicOf(session);
  if (!clinic) return null;
  const { onboardingStep } = clinic;
  const Home = HOMES[clinic.role];
  return (
    <div className="flex flex-col gap-3 md:gap-4">
      <HomeHeader clinic={clinic} />
      {onboardingStep !== null && !session?.support && (
        <OnboardingCard step={onboardingStep} />
      )}
      <Home clinic={clinic} />
    </div>
  );
}

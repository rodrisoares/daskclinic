import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { BrandMark, BrandName } from '@/components/brand';
import { LeaveToLogin } from '@/components/layout/internal-area';
import { ThemeToggle } from '@/components/layout/theme-toggle';
import { buttonStyles } from '@/components/ui/button-styles';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import {
  useAccountTheme,
  useFollowAccountTheme,
} from '@/lib/account/use-account-theme';
import { onboardingApi, onboardingKey } from '@/lib/onboarding/onboarding-api';
import type { OnboardingView } from '@/lib/onboarding/onboarding-api';
import { CLINIC_HOME } from '@/lib/navigation/profile-menus';
import { activeClinicOf, ofClinic } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';
import { isReadOnlySituation } from '@/lib/subscription/read-only';
import { Wizard } from './wizard';

/** A tela cheia, sem o menu: o topo e o que vem embaixo dele. */
function Frame({
  clinicName,
  children,
}: {
  clinicName: string;
  children: ReactNode;
}) {
  const changeTheme = useAccountTheme();
  return (
    <div className="flex min-h-svh flex-col bg-surface-root">
      <header className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-b border-surface-border bg-surface px-3.5 py-2.5 md:px-8">
        <div className="flex items-center gap-2.5">
          <BrandMark className="size-9 rounded-lg text-[19px]" />
          <BrandName className="text-[21px] max-[359px]:sr-only" />
        </div>
        <p className="min-w-0 text-sm wrap-anywhere text-label max-md:order-last max-md:basis-full md:max-w-[40%] md:border-l md:border-surface-border md:pl-4">
          Primeiros ajustes {ofClinic(clinicName)}
        </p>
        <span className="ml-auto text-[13px] text-subtle max-lg:hidden">
          Tudo é salvo a cada passo.
        </span>
        <div className="flex items-center gap-2 max-lg:ml-auto md:gap-4">
          <ThemeToggle
            onChange={changeTheme}
            className="flex size-11 flex-none items-center justify-center rounded-full border border-surface-border bg-surface md:size-10"
          />
          <Link
            to={CLINIC_HOME}
            className={buttonStyles({
              variant: 'secondary',
              size: 'sm',
              className: 'max-md:h-11',
            })}
          >
            Continuar depois
          </Link>
        </div>
      </header>
      {children}
    </div>
  );
}

/** No mesmo lugar do passo pronto, com a barra e a prévia ao lado. */
const Loading = () => (
  <>
    <div className="h-1.5 bg-surface-border" />
    <div className="flex flex-1 items-start justify-center gap-8 px-3.5 pt-5 pb-10 md:px-8">
      <main className="flex min-w-0 max-w-[700px] flex-1 flex-col gap-5 rounded-[18px] border border-surface-border bg-surface px-4 py-6 shadow-entry md:px-9 md:py-8">
        <LoadingLabel />
        <Skeleton className="w-40" />
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="w-full" />
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-11 w-36 self-end rounded-lg" />
      </main>
      <div className="flex w-[340px] flex-none flex-col gap-2.5 max-lg:hidden">
        <Skeleton className="w-36" />
        <Skeleton className="w-full" />
        <Skeleton className="h-[480px] w-[300px] rounded-[36px]" />
      </div>
    </div>
  </>
);

function ClinicOnboarding({ clinic }: { clinic: SessionClinic }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const { reload } = useSession();
  const queryKey = onboardingKey(clinic.id);
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => onboardingApi.view(signal),
    staleTime: 0,
  });
  const { data } = query;
  const isCompleted = data?.isCompleted;

  // Concluído, aqui ou em outra aba. A sessão vem antes, para o Início já abrir
  // sem o quadro que continua o passo a passo.
  useEffect(() => {
    if (!isCompleted) return;
    void reload().then(() => navigate(CLINIC_HOME, { replace: true }));
  }, [isCompleted, reload, navigate]);

  const save = async (action: () => Promise<OnboardingView>) => {
    const next = await action();
    // Uma busca que saiu antes traria os dados de antes.
    await client.cancelQueries({ queryKey });
    client.setQueryData(queryKey, next);
    return next;
  };

  return (
    <Frame clinicName={data?.clinic.name ?? clinic.name}>
      {data && !data.isCompleted ? (
        <Wizard view={data} save={save} refetch={() => void query.refetch()} />
      ) : query.isError && !data ? (
        <main className="mx-auto w-full max-w-[700px] px-3.5 py-5">
          <LoadFailure query={query} />
        </main>
      ) : (
        <Loading />
      )}
    </Frame>
  );
}

function FollowTheme() {
  useFollowAccountTheme();
  return null;
}

/**
 * O passo a passo da clínica nova, só para quem é titular e até ele terminar. Os
 * outros vão ao Início.
 */
export function OnboardingPage() {
  const { person, session, destination, settle } = useSession();
  const clinic = activeClinicOf(session);
  const isPending = Boolean(session?.pending);
  const isOpen =
    clinic !== undefined &&
    clinic.onboardingStep !== null &&
    !session?.support &&
    !isReadOnlySituation(clinic.situation);

  useEffect(() => {
    document.title = 'Passo a passo inicial · DaskClinic';
  }, []);
  // A tela pedida já abriu: dali em diante, o destino volta a ser o Início.
  const isShown = isOpen && !isPending;
  useEffect(() => {
    if (isShown) settle();
  }, [isShown, settle]);

  if (!person) return <LeaveToLogin />;
  if (isPending) return <Navigate to={destination} replace />;
  if (!isOpen) return <Navigate to={CLINIC_HOME} replace />;
  return (
    <>
      <FollowTheme />
      <ClinicOnboarding key={clinic.id} clinic={clinic} />
    </>
  );
}

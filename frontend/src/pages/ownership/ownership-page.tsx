import { useEffect, useRef } from 'react';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { errorMessage } from '@/lib/api/api-error';
import { PLATFORM_TIME_ZONE } from '@/lib/notifications/notification-times';
import type { OwnershipView } from '@/lib/ownership/ownership-api';
import { useOwnership } from '@/lib/ownership/use-ownership';
import { useSession } from '@/lib/session/session';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { ChooseOwner } from './choose-owner';
import { HolderCard, NotHolder, WhatChanges } from './ownership-parts';
import { PassedOn } from './passed-on';
import { ReceivedRequest } from './received-request';
import { SentRequest } from './sent-request';

type Stage = 'choose' | 'sent' | 'received' | 'passed' | 'other';

function stageOf({ holder, request, passedTo }: OwnershipView): Stage {
  if (request) return request.direction;
  if (holder.isMe) return 'choose';
  return passedTo ? 'passed' : 'other';
}

function Loading() {
  return (
    <>
      <LoadingLabel />
      <Skeleton className="h-[117px] rounded-[14px] max-[375px]:h-[153px] md:h-[97px]" />
      <div className="grid grid-cols-1 items-start gap-4 @min-[860px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Skeleton className="h-[593px] rounded-[14px] max-[340px]:h-[670px] md:h-[505px]" />
        <Skeleton className="h-[479px] rounded-[14px] max-[375px]:h-[533px] max-[340px]:h-[575px] md:h-[401px]" />
      </div>
    </>
  );
}

function Ownership({ view }: { view: OwnershipView }) {
  const { clinic } = useSession();
  const clinicName = clinic?.name ?? '';
  const timeZone = clinic?.timezone ?? PLATFORM_TIME_ZONE;
  const stage = stageOf(view);
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef(stage);

  // O botão clicado some com o cartão: o foco vai para o título do novo.
  useEffect(() => {
    if (shown.current === stage) return;
    shown.current = stage;
    box.current?.querySelector('h2')?.focus();
  }, [stage]);

  const shared = { view, clinicName, timeZone };
  return (
    <>
      <HolderCard {...shared} />
      {stage === 'other' ? (
        <NotHolder />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 @min-[860px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div ref={box} className="min-w-0">
            {stage === 'choose' && <ChooseOwner owners={view.owners} />}
            {stage === 'sent' && view.request && (
              <SentRequest
                request={view.request}
                clinicName={clinicName}
                timeZone={timeZone}
              />
            )}
            {stage === 'received' && view.request && (
              <ReceivedRequest
                key={view.request.id}
                request={view.request}
                clinicName={clinicName}
              />
            )}
            {stage === 'passed' && view.passedTo && (
              <PassedOn passedTo={view.passedTo} timeZone={timeZone} />
            )}
          </div>
          <WhatChanges view={view} />
        </div>
      )}
    </>
  );
}

function OwnerOwnershipPage({ isHolder }: { isHolder: boolean }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { reload } = useSession();
  const query = useOwnership();
  const { data } = query;
  const changed =
    query.error !== null && 'code' in query.error
      ? query.error.code === 'FORBIDDEN'
      : data !== undefined && data.holder.isMe !== isHolder;

  // A titularidade ou o papel mudou: o menu e as permissões vêm da sessão.
  useEffect(() => {
    if (changed) void reload();
  }, [changed, reload]);

  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        {isDesktop && (
          <h1 className="font-heading text-2xl leading-tight font-semibold">
            Transferir a titularidade
          </h1>
        )}
        <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
          Titular é o dono ou a dona que responde pela assinatura. Só quem é
          titular passa a titularidade, e só para outro dono.
        </p>
      </div>
      {data ? (
        <Ownership view={data} />
      ) : query.isError ? (
        <div className="rounded-xl border border-surface-border bg-surface">
          <ErrorState
            description={errorMessage(query.error)}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        </div>
      ) : (
        <Loading />
      )}
    </div>
  );
}

/** Administração › Transferir a titularidade. Só para donos. */
export function OwnershipPage() {
  const { session } = useSession();
  const clinic = session?.clinics.find(
    ({ id }) => id === session.activeClinicId,
  );
  if (clinic?.role !== 'OWNER') return <PlaceholderPage />;
  return <OwnerOwnershipPage key={clinic.id} isHolder={clinic.isHolder} />;
}

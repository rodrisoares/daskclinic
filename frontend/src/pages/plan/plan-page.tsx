import { OpenButton } from '@/components/subscription/write-button';
import { HIDDEN_PRICES_TEXT } from '@/lib/support/support-texts';
import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { errorMessage } from '@/lib/api/api-error';
import { formatMoney } from '@/lib/format/format';
import { CYCLE_NAMES, seatsText } from '@/lib/plan/plan-prices';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';
import { lockReason } from '@/lib/subscription/plan-notice';
import { monthlyWith, seatsSummary } from '@/lib/subscription/seat-change';
import type {
  SeatHolder,
  SubscriptionView,
} from '@/lib/subscription/subscription-api';
import { useSubscription } from '@/lib/subscription/use-subscription';
import { shortDay } from '@/lib/team/people';
import { cn } from '@/lib/utils';
import { PlaceholderPage } from '@/pages/placeholder-page';
import {
  BillingSoon,
  CouponSoon,
  CycleSoon,
  InvoiceSoon,
  PhotoSpaceSoon,
  PlanBlock,
} from './plan-parts';
import { SeatsDialog } from './seats-dialog';

/** Acima disso, as vagas livres viram uma etiqueta só. */
const FREE_CHIPS = 5;

function HolderChip({
  holder: { kind, name, role, expiresAt },
  timeZone,
}: {
  holder: SeatHolder;
  timeZone: string;
}) {
  const isInvite = kind === 'invite';
  return (
    <StatusTag
      className={cn(
        'max-w-full wrap-anywhere whitespace-normal',
        isInvite
          ? 'border border-dashed border-warning-strong-text bg-warning-strong text-warning-soft-text'
          : role === 'OWNER'
            ? 'bg-pro-rosa-block text-pro-rosa-text'
            : 'bg-pro-azul-block text-pro-azul-text',
      )}
    >
      {name}
      {isInvite
        ? ` · convite pendente${expiresAt ? ` até ${shortDay(expiresAt, timeZone)}` : ''}`
        : role === 'OWNER' && ' (dono(a) que atende)'}
    </StatusTag>
  );
}

function Seats({
  view,
  clinic,
}: {
  view: SubscriptionView;
  clinic: SessionClinic;
}) {
  const [dialog, setDialog] = useState({ open: false, round: 0 });
  const { seats, seatHolders, situation, holderName } = view;
  const free = Math.max(0, seats - seatHolders.length);
  const canChange = clinic.isHolder && situation !== 'CANCELED';
  return (
    <>
      <PlanBlock
        label="Vagas contratadas"
        action={
          canChange && (
            <OpenButton
              variant="secondary"
              icon="patients"
              className="max-md:h-12 max-md:w-full"
              onClick={() =>
                setDialog(({ round }) => ({ open: true, round: round + 1 }))
              }
            >
              {situation === 'READ_ONLY'
                ? 'Diminuir vagas'
                : 'Mudar quantidade'}
            </OpenButton>
          )
        }
      >
        <strong className="font-heading text-xl leading-tight font-semibold">
          {seatHolders.length} de {seatsText(seats)} em uso
        </strong>
        <span className="text-[13px] text-label">{seatsSummary(view)}</span>
        <ul className="flex max-w-full flex-wrap gap-1.5 py-0.5">
          {seatHolders.map((holder) => (
            <li key={holder.id} className="flex max-w-full">
              <HolderChip holder={holder} timeZone={clinic.timezone} />
            </li>
          ))}
          {Array.from({ length: free > FREE_CHIPS ? 1 : free }, (_, index) => (
            <li key={index} className="flex">
              <StatusTag className="border border-dashed border-input-border bg-surface text-subtle">
                {free > FREE_CHIPS ? `${free} vagas livres` : 'Vaga livre'}
              </StatusTag>
            </li>
          ))}
        </ul>
        <span className="flex items-start gap-1.5 text-xs leading-[1.4] text-subtle">
          <Icon name="info" size={14} className="mt-px" />A recepção e os donos
          que não atendem não ocupam vaga.
        </span>
        {!clinic.isHolder && situation !== 'CANCELED' && (
          <span className="flex items-start gap-1.5 text-xs leading-[1.4] text-subtle">
            <Icon name="lock" size={14} className="mt-px" />
            Só quem é titular{holderName && `, ${holderName},`} muda as vagas.
          </span>
        )}
        <Link
          to="/app/configuracoes/profissionais"
          className="text-sm font-medium text-link underline hover:no-underline"
        >
          Ver em Profissionais
        </Link>
      </PlanBlock>
      {dialog.round > 0 && canChange && (
        <SeatsDialog
          key={dialog.round}
          open={dialog.open}
          onClose={() => setDialog(({ round }) => ({ open: false, round }))}
          view={view}
          timeZone={clinic.timezone}
        />
      )}
    </>
  );
}

function PriceLines({ view }: { view: SubscriptionView }) {
  const { baseCents, seatCents, seats, cycle } = view;
  if (baseCents === null || seatCents === null) {
    return <p className="text-sm text-subtle">{HIDDEN_PRICES_TEXT}</p>;
  }
  const extra = seats - 1;
  const lines = [
    { label: 'Valor base, com 1 vaga', value: formatMoney(baseCents) },
    ...(extra > 0
      ? [
          {
            label: `${extra} ${extra === 1 ? 'vaga' : 'vagas'} a mais × ${formatMoney(seatCents)}`,
            value: formatMoney(seatCents * extra),
          },
        ]
      : []),
  ];
  const row =
    'flex items-baseline justify-between gap-4 border-b border-overlay-divider py-2.5 text-sm';
  return (
    <dl className="flex flex-col">
      {lines.map(({ label, value }) => (
        <div key={label} className={row}>
          <dt>{label}</dt>
          <dd className="font-medium whitespace-nowrap">{value}</dd>
        </div>
      ))}
      <div className={cn(row, 'border-0 font-semibold')}>
        <dt>Por mês, no ciclo {CYCLE_NAMES[cycle]}</dt>
        <dd className="font-heading text-[19px] whitespace-nowrap">
          {formatMoney(monthlyWith(view, seats))}
        </dd>
      </div>
    </dl>
  );
}

function ReadOnlyBox({
  view,
  clinic: { isHolder, timezone },
}: {
  view: SubscriptionView;
  clinic: SessionClinic;
}) {
  return (
    <Notice tone="error" className="rounded-[14px] px-4 py-3.5 text-sm">
      <strong className="block font-semibold">
        A clínica está em somente leitura
      </strong>
      {lockReason(view, timezone)} Só Meu plano funciona: o pagamento libera
      tudo na hora.{' '}
      {isHolder
        ? 'Para pagar menos, você também pode diminuir as vagas, escolhendo quem perde a agenda.'
        : `Quem é titular${view.holderName ? `, ${view.holderName},` : ''} também pode diminuir as vagas para pagar menos.`}
    </Notice>
  );
}

function Loading() {
  return (
    <>
      <LoadingLabel />
      <Skeleton className="h-[320px] rounded-[14px] md:h-[193px]" />
      <Skeleton className="h-[760px] rounded-[14px] md:h-[600px]" />
    </>
  );
}

function OwnerPlanPage({ clinic }: { clinic: SessionClinic }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const query = useSubscription();
  const { data } = query;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        {isDesktop && (
          <h1 className="font-heading text-2xl leading-tight font-semibold">
            Meu plano
          </h1>
        )}
        <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
          O que a clínica paga, quando vence e como pagar. Quem é titular
          altera; os outros donos veem.
        </p>
      </div>
      {data ? (
        <>
          {data.situation === 'READ_ONLY' && (
            <ReadOnlyBox view={data} clinic={clinic} />
          )}
          <InvoiceSoon />
          <SectionCard icon="receipt" title="O seu plano">
            <p className="text-sm leading-normal">
              Um plano só, com todos os recursos. A clínica contrata vagas e
              paga por elas, ocupadas ou não. Ocupa vaga quem tem agenda:
              profissionais e donos que atendem.
            </p>
            <Seats view={data} clinic={clinic} />
            <PhotoSpaceSoon />
            <PriceLines view={data} />
            <CouponSoon />
          </SectionCard>
          <CycleSoon cycle={data.cycle} />
          <BillingSoon />
        </>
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

/** Administração › Meu plano. Só para donos. */
export function PlanPage() {
  const clinic = activeClinicOf(useSession().session);
  if (clinic?.role !== 'OWNER') return <PlaceholderPage />;
  return <OwnerPlanPage key={clinic.id} clinic={clinic} />;
}

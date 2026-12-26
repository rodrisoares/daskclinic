import { LoadFailure } from '@/components/ui/load-failure';
import { Link, useParams, useSearchParams } from 'react-router';
import { Icon } from '@/components/icon';
import { buttonStyles } from '@/components/ui/button-styles';
import { supportPath } from '@/lib/platform/paths';
import { Notice } from '@/components/ui/notice';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tab-list';
import { tabPanel } from '@/components/ui/tab-panel';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNow } from '@/hooks/use-now';
import { ApiError } from '@/lib/api/api-error';
import {
  momentText,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import {
  activityText,
  BLOCK_KINDS,
  CLINIC_TYPES,
  clinicAlert,
  withoutPeriod,
} from '@/lib/platform/clinic-texts';
import type { ClinicDetail, ClinicMember } from '@/lib/platform/clinics-api';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { platformDate } from '@/lib/platform/platform-days';
import { useClinic } from '@/lib/platform/use-platform';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { BlockDialog, UnblockDialog } from './block-dialogs';
import { ClinicsBreadcrumb } from './breadcrumb';
import { ChangeSeatsDialog } from './change-seats-dialog';
import { ClinicActions } from './clinic-actions';
import type { ClinicActionId } from './clinic-actions';
import { HistoryTab, SubscriptionTab, SupportTab } from './clinic-other-tabs';
import { SummaryTab } from './clinic-summary-tab';
import { TeamTab } from './clinic-team-tab';
import type { MemberAction } from './clinic-team-tab';
import { ExtendTrialDialog } from './extend-trial-dialog';
import { HolderInviteCard } from './holder-invite';
import { ChangeEmailDialog, MemberTwoFactorDialog } from './member-dialogs';
import { AlertLine, ClinicTags } from './platform-parts';
import { useDialog } from '@/hooks/use-dialog';

type TabId = 'resumo' | 'equipe' | 'assinatura' | 'suporte' | 'historico';

const SUPER_ADMIN_TABS: { id: TabId; label: string }[] = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'equipe', label: 'Equipe' },
  { id: 'assinatura', label: 'Assinatura e faturas' },
  { id: 'suporte', label: 'Suporte' },
  { id: 'historico', label: 'Histórico' },
];
const ATTENDANT_TABS: { id: TabId; label: string }[] = [
  { id: 'resumo', label: 'Resumo' },
  { id: 'equipe', label: 'Equipe' },
  { id: 'suporte', label: 'Chamados e acessos' },
  { id: 'historico', label: 'Histórico' },
];

const DIALOGS = {
  seats: ChangeSeatsDialog,
  trial: ExtendTrialDialog,
  block: BlockDialog,
  unblock: UnblockDialog,
};

function BlockedBanner({
  blocked: { at, kind, reason, byName },
  now,
}: {
  blocked: NonNullable<ClinicDetail['blocked']>;
  now: number;
}) {
  return (
    <Notice tone="warning" className="rounded-[14px] px-4 py-3.5 text-sm">
      <strong className="block font-semibold">
        Clínica bloqueada {momentText(at, now, PLATFORM_TIME_ZONE)}, por{' '}
        {byName}.
      </strong>
      <span className="wrap-anywhere">
        {BLOCK_KINDS[kind].label}: {withoutPeriod(reason)}.
      </span>{' '}
      Ninguém da equipe entra: depois do login aparece "Clínica bloqueada", com
      o botão para abrir chamado. O link público está fora do ar. Nada foi
      apagado.
    </Notice>
  );
}

function ClinicHeader({ clinic, now }: { clinic: ClinicDetail; now: number }) {
  const { id, name, type, createdAt, lastActivityAt } = clinic;
  // No celular, o título da página é o do topo.
  const Title = useMediaQuery(DESKTOP_QUERY) ? 'h1' : 'h2';
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
        <Title className="font-heading text-xl leading-tight font-semibold wrap-anywhere md:text-2xl">
          {name}
        </Title>
        <p className="text-sm leading-[1.45] text-nav-text">
          {[
            type && CLINIC_TYPES[type],
            `cliente desde ${platformDate(createdAt)}`,
            `última atividade: ${activityText(lastActivityAt, now)}`,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5 max-md:w-full">
        <ClinicTags clinic={clinic} />
        <Link
          to={supportPath(id)}
          className={buttonStyles({
            size: 'md',
            className: 'max-md:h-12 max-md:w-full',
          })}
        >
          <Icon name="headset" strokeWidth={2} />
          Entrar pelo acesso de suporte
        </Link>
      </div>
    </div>
  );
}

function ClinicView({ clinic }: { clinic: ClinicDetail }) {
  const now = useNow();
  const isSuperAdmin = useIsSuperAdmin();
  const [params, setParams] = useSearchParams();
  const tabs = isSuperAdmin ? SUPER_ADMIN_TABS : ATTENDANT_TABS;
  const tab = tabs.find(({ id }) => id === params.get('aba'))?.id ?? 'resumo';
  const openTab = (id: TabId) =>
    setParams(id === 'resumo' ? {} : { aba: id }, {
      replace: true,
      preventScrollReset: true,
    });
  const clinicDialog = useDialog<ClinicActionId>();
  const memberDialog = useDialog<{
    action: MemberAction;
    member: ClinicMember;
  }>();
  const ClinicDialog = clinicDialog.target && DIALOGS[clinicDialog.target];
  const MemberDialog =
    memberDialog.target?.action === 'email'
      ? ChangeEmailDialog
      : MemberTwoFactorDialog;
  const { blocked, holderInvite } = clinic;
  // O bloqueio e o convite têm a faixa e o cartão deles.
  const alert = blocked || holderInvite ? null : clinicAlert(clinic, now);

  return (
    <>
      <ClinicsBreadcrumb current={clinic.name} />
      <ClinicHeader clinic={clinic} now={now} />
      {blocked && <BlockedBanner blocked={blocked} now={now} />}
      {alert && alert.tone !== 'success' && <AlertLine alert={alert} />}
      <div className="grid grid-cols-1 items-start gap-4 @min-[960px]:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          {holderInvite && (
            <HolderInviteCard
              clinic={clinic}
              invite={holderInvite}
              canAct={isSuperAdmin}
            />
          )}
          <TabList
            label="Partes da clínica"
            tabs={tabs}
            current={tab}
            onChange={openTab}
          />
          <div {...tabPanel(tab)} className="flex min-w-0 flex-col gap-4">
            {tab === 'resumo' && (
              <SummaryTab {...{ clinic, isSuperAdmin }} onOpenTab={openTab} />
            )}
            {tab === 'equipe' && (
              <TeamTab
                {...{ clinic, now, isSuperAdmin }}
                onAction={(action, member) =>
                  memberDialog.show({ action, member })
                }
              />
            )}
            {tab === 'assinatura' && <SubscriptionTab clinic={clinic} />}
            {tab === 'suporte' && (
              <SupportTab {...{ clinic, now, isSuperAdmin }} />
            )}
            {tab === 'historico' && <HistoryTab {...{ clinic, now }} />}
          </div>
        </div>
        <ClinicActions
          {...{ clinic, isSuperAdmin }}
          onAction={clinicDialog.show}
        />
      </div>
      {ClinicDialog && (
        <ClinicDialog
          key={clinicDialog.round}
          {...clinicDialog.props}
          clinic={clinic}
        />
      )}
      {memberDialog.target && (
        <MemberDialog
          key={memberDialog.round}
          {...memberDialog.props}
          clinic={clinic}
          member={memberDialog.target.member}
        />
      )}
    </>
  );
}

function Loading() {
  return (
    <>
      <LoadingLabel />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-[52px] w-full max-w-xl rounded-lg" />
      <div className="grid grid-cols-1 items-start gap-4 @min-[960px]:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 rounded-lg" />
          <Skeleton className="h-[420px] rounded-[14px]" />
        </div>
        <Skeleton className="h-[640px] rounded-[14px]" />
      </div>
    </>
  );
}

function ClinicArea({ id }: { id: string }) {
  const query = useClinic(id);
  const { data, error } = query;
  const isMissing =
    error instanceof ApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_ERROR');
  if (!data && isMissing) return <PlaceholderPage missing />;
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      {data ? (
        <ClinicView clinic={data} />
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <Loading />
      )}
    </div>
  );
}

/** Plataforma › Clínicas › uma clínica. As abas mudam com o papel. */
export function ClinicPage() {
  const { clinicId = '' } = useParams();
  return <ClinicArea key={clinicId} id={clinicId} />;
}

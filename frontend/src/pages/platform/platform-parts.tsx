import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { ErrorState } from '@/components/ui/screen-state';
import { StatusTag } from '@/components/ui/status-tag';
import type { TagTone } from '@/components/ui/status-tag';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { errorMessage } from '@/lib/api/api-error';
import type { ClinicAlert } from '@/lib/platform/clinic-texts';
import { SITUATION_NAMES } from '@/lib/platform/clinic-texts';
import type { ClinicSummary, HolderInvite } from '@/lib/platform/clinics-api';
import type { ClinicSituation } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';

const SITUATION_TONES: Record<ClinicSituation, TagTone> = {
  ACTIVE: 'success',
  TRIAL: 'info',
  PAST_DUE: 'warning',
  READ_ONLY: 'warning',
  BLOCKED: 'danger',
  CANCELED: 'neutral',
};

/** A situação da assinatura, com a cor dela. */
export function ClinicSituationTag({
  situation,
}: {
  situation: ClinicSituation;
}) {
  return (
    <StatusTag
      tone={SITUATION_TONES[situation]}
      className={cn(
        situation === 'READ_ONLY' && 'bg-pro-laranja-bg text-pro-laranja-text',
      )}
    >
      {SITUATION_NAMES[situation]}
    </StatusTag>
  );
}

const INVITE_TAGS: Record<
  HolderInvite['status'],
  { label: string; tone: TagTone }
> = {
  PENDING: { label: 'Convite pendente', tone: 'info' },
  EXPIRED: { label: 'Convite vencido', tone: 'warning' },
  DECLINED: { label: 'Convite recusado', tone: 'warning' },
};

/** A situação e, sem ninguém como titular, como está o convite. */
export function ClinicTags({
  clinic: { situation, holderInvite },
  className,
}: {
  clinic: Pick<ClinicSummary, 'situation' | 'holderInvite'>;
  className?: string;
}) {
  const invite = holderInvite && INVITE_TAGS[holderInvite.status];
  return (
    <span className={cn('flex flex-wrap gap-1.5', className)}>
      <ClinicSituationTag situation={situation} />
      {invite && <StatusTag tone={invite.tone}>{invite.label}</StatusTag>}
    </span>
  );
}

const ALERT_TONES: Record<ClinicAlert['tone'], string> = {
  error: 'border-error-soft-border bg-error-soft text-error-soft-text',
  warning: 'border-warning-soft-border bg-warning-soft text-warning-soft-text',
  info: 'border-info-soft-border bg-info-soft text-info-text',
  success: 'border-success-soft-border bg-success-soft text-success-soft-text',
};

/** O aviso de uma clínica da lista. Não é lido sozinho pelo leitor de tela. */
export function AlertLine({
  alert,
  className,
}: {
  alert: ClinicAlert;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'flex items-start gap-1.5 rounded-lg border px-2.5 py-2 text-[13px] leading-[1.4] wrap-anywhere',
        ALERT_TONES[alert.tone],
        className,
      )}
    >
      <Icon
        name={alert.tone === 'success' ? 'check' : 'info'}
        size={16}
        strokeWidth={2}
        className="mt-px"
      />
      <span className="min-w-0">{alert.text}</span>
    </span>
  );
}

/** O título da tela e a frase embaixo. No celular, o título fica no topo. */
export function PageIntro({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="flex min-w-0 flex-1 basis-72 flex-col gap-1">
        {isDesktop && (
          <h1 className="font-heading text-2xl leading-tight font-semibold">
            {title}
          </h1>
        )}
        <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
          {children}
        </p>
      </div>
      {action}
    </div>
  );
}

/** A falha ao abrir a tela, com o botão de tentar de novo. */
export function LoadFailure({
  query,
}: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
}) {
  return (
    <div className="rounded-[14px] border border-surface-border bg-surface">
      <ErrorState
        description={errorMessage(query.error)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    </div>
  );
}

/** Um dado com o nome à esquerda, como no resumo de uma clínica. */
export function DataRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[118px_minmax(0,1fr)] gap-3 border-b border-overlay-divider py-2 text-sm leading-[1.45] last:border-b-0">
      <dt className="text-[13px] text-subtle">{label}</dt>
      <dd className="min-w-0 wrap-anywhere">{children}</dd>
    </div>
  );
}

/** Uma lista curta do que acontece ao confirmar. */
export function EffectList({
  title,
  effects,
}: {
  title: string;
  effects: string[];
}) {
  return (
    <div className="flex flex-col gap-1.5 text-sm leading-normal">
      <strong className="font-semibold">{title}</strong>
      <ul className="flex list-disc flex-col gap-1 pl-[18px]">
        {effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
    </div>
  );
}

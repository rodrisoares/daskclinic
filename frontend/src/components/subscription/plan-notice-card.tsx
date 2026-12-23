import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { StatusTag } from '@/components/ui/status-tag';
import type { TagTone } from '@/components/ui/status-tag';
import { PLAN_PATH } from '@/lib/navigation/profile-menus';
import type { PlanNotice, PlanStep } from '@/lib/subscription/plan-notice';
import type { ClinicSituation } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';

const TONES: Record<
  PlanNotice['tone'],
  { card: string; icon: string; title: string; tag: TagTone }
> = {
  info: {
    card: 'border-info-soft-border bg-info-soft',
    icon: 'bg-tag-info-bg text-tag-info-text',
    title: 'text-info-text',
    tag: 'info',
  },
  danger: {
    card: 'border-error-soft-border bg-error-soft',
    icon: 'bg-tag-danger-bg text-tag-danger-text dark:bg-surface',
    title: 'text-error-soft-text',
    tag: 'danger',
  },
  neutral: {
    card: 'border-input-border bg-surface',
    icon: 'bg-tag-neutral-bg text-tag-neutral-text',
    title: '',
    tag: 'neutral',
  },
};

/** As etapas da assinatura: deitadas no computador, em pé no celular. */
function Timeline({
  steps,
  current,
  currentLabel,
}: Pick<PlanNotice, 'steps' | 'current' | 'currentLabel'>) {
  const last = steps.length - 1;
  const step = ({ title, detail }: PlanStep, index: number) => {
    const isDone = index < current;
    const isHere = index === current;
    return (
      <li
        key={title}
        aria-current={isHere ? 'step' : undefined}
        className="flex min-w-0 flex-1 gap-2.5 md:flex-col md:gap-[5px] md:pr-2.5"
      >
        <span
          aria-hidden="true"
          className="flex items-center gap-1.5 max-md:flex-col max-md:pt-0.5"
        >
          <span
            className={cn(
              'size-4 flex-none rounded-full border-[3px]',
              isDone || isHere ? 'border-foreground' : 'border-placeholder',
              isDone ? 'bg-foreground' : 'bg-surface',
            )}
          />
          {index < last && (
            <span
              className={cn(
                'flex-1 rounded-xs max-md:w-[3px] md:h-[3px]',
                isDone ? 'bg-foreground' : 'bg-sheet-handle',
              )}
            />
          )}
        </span>
        <span className="flex min-w-0 flex-col items-start gap-[3px] max-md:pb-3 md:gap-[5px]">
          <span
            className={cn(
              'text-[13px] font-semibold',
              !isHere && (isDone ? 'text-label' : 'text-subtle'),
            )}
          >
            {title}
          </span>
          <span className="text-[13px] text-subtle">{detail}</span>
          {isHere && (
            <StatusTag className="bg-surface-inverse text-toast-foreground">
              {currentLabel}
            </StatusTag>
          )}
        </span>
      </li>
    );
  };
  return (
    <ol
      aria-label="Linha do tempo da assinatura"
      className="flex rounded-xl border border-surface-border bg-surface/75 px-4 pt-3.5 pb-3 max-md:flex-col max-md:pb-0"
    >
      {steps.map(step)}
    </ol>
  );
}

function Actions({ situation }: { situation: ClinicSituation }) {
  const big = 'h-11 max-md:w-full';
  const secondary = buttonStyles({
    variant: 'secondary',
    className: `${big} text-foreground no-underline`,
  });
  if (situation === 'CANCELED') {
    return (
      <>
        <SoonLink
          className={buttonStyles({
            className: `${big} px-5 text-brand-foreground no-underline`,
          })}
        >
          <Icon name="download" strokeWidth={2} />
          Exportar os dados
        </SoonLink>
        <SoonLink className={secondary}>Reativar a assinatura</SoonLink>
      </>
    );
  }
  return (
    <>
      <Link
        to={PLAN_PATH}
        className={buttonStyles({ className: `${big} px-5` })}
      >
        <Icon name="receipt" strokeWidth={2} />
        Ver Meu plano
      </Link>
      {situation === 'READ_ONLY' && (
        <SoonLink className={secondary}>Abrir um chamado</SoonLink>
      )}
    </>
  );
}

interface PlanNoticeCardProps {
  notice: PlanNotice;
  situation: ClinicSituation;
  dismissed: boolean;
  /** Dispensa o aviso, ou o mostra de novo. */
  onDismiss: (dismissed: boolean) => Promise<void>;
}

/** O quadro da assinatura, no alto do Início dos donos. */
export function PlanNoticeCard({
  notice,
  situation,
  dismissed,
  onDismiss,
}: PlanNoticeCardProps) {
  const id = useId();
  const [saving, setSaving] = useState(false);
  const { icon, title, chip, text, steps, dismiss, pinned } = notice;
  const tone = TONES[notice.tone];
  const change = async (next: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      await onDismiss(next);
    } finally {
      setSaving(false);
    }
  };

  if (dismiss && dismissed) {
    return (
      <div
        role="note"
        className="flex flex-wrap items-center gap-2.5 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-sm"
      >
        <Icon name={icon} className="text-subtle" />
        <span className="min-w-0 flex-1">{dismiss.short}</span>
        <button
          type="button"
          aria-disabled={saving || undefined}
          onClick={() => void change(false)}
          className="min-h-8 text-[13px] font-medium text-link underline hover:no-underline"
        >
          Mostrar o aviso
        </button>
      </div>
    );
  }

  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-4 rounded-2xl border px-4 py-4 md:px-5 md:py-[18px]',
        tone.card,
      )}
    >
      <div className="grid grid-cols-[44px_minmax(0,1fr)] items-start gap-x-3.5 gap-y-1.5 lg:grid-cols-[44px_minmax(0,1fr)_auto]">
        <span
          className={cn(
            'flex size-11 items-center justify-center rounded-xl md:row-span-2',
            tone.icon,
          )}
        >
          <Icon name={icon} size={22} strokeWidth={2} />
        </span>
        <div className="flex min-h-11 min-w-0 flex-wrap content-center items-center gap-x-2.5 gap-y-1.5 md:min-h-0">
          <h2
            id={id}
            className={cn(
              'font-heading text-[19px] leading-[1.3] font-semibold',
              tone.title,
            )}
          >
            {title}
          </h2>
          <StatusTag
            tone={tone.tag}
            className={cn(tone.tag === 'danger' && 'dark:bg-surface')}
          >
            {chip}
          </StatusTag>
        </div>
        <p className="max-w-[780px] text-[15px] leading-[1.55] wrap-anywhere max-md:col-span-2 max-md:pt-1.5">
          {text}
        </p>
        <div className="flex flex-wrap items-center gap-2 max-lg:pt-2 max-md:col-span-2 md:col-start-2 lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <Actions situation={situation} />
        </div>
      </div>
      {steps.length > 0 && <Timeline {...notice} />}
      {dismiss && (
        <div className="flex flex-wrap items-center gap-2.5 text-[13px] text-subtle">
          <span className="min-w-0 flex-1 basis-52">
            Pode dispensar até {dismiss.until}. Sem pagamento, o aviso volta e
            fica fixo.
          </span>
          <Button
            variant="secondary"
            size="sm"
            className="max-md:h-11 max-md:w-full"
            loading={saving}
            onClick={() => void change(true)}
          >
            <Icon name="close" size={16} strokeWidth={2} />
            Dispensar até {dismiss.until}
          </Button>
        </div>
      )}
      {pinned && (
        <p className="flex items-start gap-2 text-[13px] text-subtle">
          <Icon name="lock" size={16} className="mt-px" />
          {pinned}
        </p>
      )}
    </section>
  );
}

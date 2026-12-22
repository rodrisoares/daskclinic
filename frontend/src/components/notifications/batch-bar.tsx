import type { ComponentProps } from 'react';
import { Icon } from '@/components/icon';
import type { NotificationView } from '@/lib/notifications/notifications-api';
import { useToastLift } from '@/hooks/use-toast-lift';
import { countText } from '@/lib/notifications/use-notification-actions';
import { cn } from '@/lib/utils';
import { SnoozeMenu } from './snooze-menu';
import type { OnSnooze } from './snooze-menu';

const BUTTON =
  'inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-toast-foreground/40 px-3 text-[13px] font-medium whitespace-nowrap text-toast-foreground outline-offset-2 hover:enabled:bg-white/10 focus-visible:outline-2 focus-visible:outline-toast-action disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) data-popup-open:bg-white/15';

function BarButton({ className, ...props }: ComponentProps<'button'>) {
  return <button type="button" className={cn(BUTTON, className)} {...props} />;
}

interface BatchBarProps {
  selected: NotificationView[];
  /** Na aba "Adiados", as ações são as do adiamento. */
  snoozedTab: boolean;
  timeZone: string;
  onRead: (ids: string[], isRead: boolean) => void;
  onSnooze: OnSnooze;
  onCancelSnooze: () => void;
  onRemove: () => void;
  onClear: () => void;
}

/** As ações nos avisos selecionados, presas embaixo da tela. */
export function BatchBar({
  selected,
  snoozedTab,
  timeZone,
  onRead,
  onSnooze,
  onCancelSnooze,
  onRemove,
  onClear,
}: BatchBarProps) {
  const ref = useToastLift();
  const fixed = selected.filter((item) => item.isFixed).length;
  const onlyFixed = fixed === selected.length;
  const unread = selected.filter((item) => !item.isRead);
  const read = selected.filter((item) => item.isRead);
  const idsOf = (items: NotificationView[]) => items.map(({ id }) => id);

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Ações nos avisos selecionados"
      className="sticky bottom-[76px] z-10 flex flex-wrap items-center gap-x-3 gap-y-2.5 rounded-2xl bg-surface-inverse px-4 py-3 text-toast-foreground shadow-toast md:bottom-3"
    >
      <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
        <strong role="status" className="text-sm font-semibold">
          {countText(
            selected.length,
            '1 aviso selecionado',
            'avisos selecionados',
          )}
        </strong>
        {fixed > 0 && (
          <span className="text-xs opacity-80">
            {countText(fixed, '1 fixo fica', 'fixos ficam')} de fora de Adiar e
            Remover.
          </span>
        )}
      </span>
      {snoozedTab ? (
        <BarButton onClick={onCancelSnooze}>Cancelar adiamento</BarButton>
      ) : (
        <>
          <BarButton
            disabled={unread.length === 0}
            onClick={() => onRead(idsOf(unread), true)}
          >
            Marcar como lidos
          </BarButton>
          <BarButton
            disabled={read.length === 0}
            onClick={() => onRead(idsOf(read), false)}
          >
            Marcar como não lidos
          </BarButton>
        </>
      )}
      <SnoozeMenu
        label={
          snoozedTab
            ? 'Mudar o adiamento dos avisos selecionados'
            : 'Adiar os avisos selecionados'
        }
        side="top"
        timeZone={timeZone}
        disabled={onlyFixed}
        onSnooze={onSnooze}
        triggerClassName={BUTTON}
      >
        <Icon name="clock" size={16} strokeWidth={2} />
        {snoozedTab ? 'Mudar o adiamento' : 'Adiar'}
        <Icon name="chevronDown" size={14} strokeWidth={2} />
      </SnoozeMenu>
      <BarButton disabled={onlyFixed} onClick={onRemove}>
        <Icon name="trash" size={16} strokeWidth={2} />
        Remover
      </BarButton>
      <BarButton
        onClick={onClear}
        className="border-transparent px-2.5 text-toast-action"
      >
        Limpar a seleção
      </BarButton>
    </div>
  );
}

import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { StatusTag } from '@/components/ui/status-tag';
import { categoryOf } from '@/lib/notifications/notification-categories';
import {
  clockTime,
  dayOf,
  returnText,
  sinceText,
} from '@/lib/notifications/notification-times';
import type { NotificationView } from '@/lib/notifications/notifications-api';
import { useIsSupport } from '@/lib/support/use-support';
import { cn } from '@/lib/utils';
import { CategoryIcon } from './category-icon';
import { SnoozeMenu } from './snooze-menu';
import type { OnSnooze } from './snooze-menu';

const ICON_BUTTON =
  'flex size-[34px] flex-none items-center justify-center rounded-[9px] border border-button-secondary-border bg-button-secondary text-label hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))] data-popup-open:bg-surface-active data-popup-open:text-nav-active-text';

function IconButton({
  icon,
  title,
  about,
  onClick,
}: {
  icon: IconName;
  title: string;
  about: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={`${title}: ${about}`}
      onClick={onClick}
      className={ICON_BUTTON}
    >
      <Icon name={icon} size={16} strokeWidth={2} />
    </button>
  );
}

interface NotificationRowProps {
  item: NotificationView;
  now: number;
  timeZone: string;
  selected: boolean;
  onSelect: () => void;
  onRead: (isRead: boolean) => void;
  onSnooze: OnSnooze;
  onCancelSnooze: () => void;
  onRemove: () => void;
}

/**
 * Uma linha da central. O link do título cobre a linha toda, menos a caixa e os
 * botões. No celular, os botões ficam embaixo do texto.
 */
export function NotificationRow({
  item,
  now,
  timeZone,
  selected,
  onSelect,
  onRead,
  onSnooze,
  onCancelSnooze,
  onRemove,
}: NotificationRowProps) {
  const isSupport = useIsSupport();
  const { title, body, link, screen, isFixed, isRead, snoozedUntil } = item;
  const isNew = !isRead && !snoozedUntil;
  const since = sinceText(item.createdAt, now, timeZone);
  const snoozeTitle = snoozedUntil ? 'Mudar o adiamento' : 'Adiar';
  const returns =
    snoozedUntil &&
    returnText(
      clockTime(snoozedUntil, timeZone),
      dayOf(clockTime(now, timeZone)),
    );

  return (
    <li
      className={cn(
        'relative flex flex-wrap items-start gap-x-3 gap-y-2.5 border-t border-overlay-divider px-4 py-3 hover:bg-row-hover md:flex-nowrap md:px-5',
        isNew && 'bg-info-soft',
        selected && 'bg-row-selected shadow-[inset_3px_0_0_var(--brand)]',
      )}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onSelect}
        aria-label={`Selecionar o aviso ${title}, ${since}`}
        className="relative z-[1] mt-[9px] size-[18px] flex-none cursor-pointer accent-brand"
      />
      <span
        className={cn(
          'mt-3.5 size-2 flex-none rounded-full',
          isNew && 'bg-brand',
        )}
      />
      <CategoryIcon category={item.category} />
      <div className="flex min-w-0 flex-1 flex-col gap-[3px] wrap-anywhere">
        <Link
          to={link}
          onClick={() => {
            if (isNew && !isSupport) onRead(true);
          }}
          className={cn(
            'self-start text-sm leading-[1.4] text-foreground no-underline outline-none after:absolute after:inset-0 hover:underline focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus-ring',
            isNew ? 'font-semibold' : 'font-medium',
          )}
        >
          {isNew && <span className="sr-only">Não lido: </span>}
          {title}
          <span className="sr-only">, abre {screen}</span>
        </Link>
        <span className="text-sm leading-[1.45] text-nav-text">{body}</span>
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs leading-normal text-subtle">
          <span>
            {since} · {categoryOf(item.category).label} · Abre {screen}
          </span>
          {returns && (
            <StatusTag tone="warning">
              <Icon name="clock" size={12} strokeWidth={2.2} />
              Volta {returns}
            </StatusTag>
          )}
        </span>
      </div>
      <div className="relative z-[1] mt-px flex flex-none items-center gap-1.5 max-md:ml-auto max-md:basis-full max-md:justify-end">
        {snoozedUntil ? (
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Cancelar o adiamento: ${title}`}
            onClick={onCancelSnooze}
          >
            Cancelar adiamento
          </Button>
        ) : (
          <IconButton
            icon={isRead ? 'mail' : 'check'}
            title={isRead ? 'Marcar como não lido' : 'Marcar como lido'}
            about={title}
            onClick={() => onRead(!isRead)}
          />
        )}
        {isFixed ? (
          <span
            title="Aviso fixo: não dá para adiar nem remover."
            className="inline-flex h-[34px] w-[74px] items-center justify-center gap-1 rounded-full bg-tag-neutral-bg text-xs font-medium text-tag-neutral-text"
          >
            <Icon name="lock" size={14} strokeWidth={2} />
            Fixo
            <span className="sr-only">: não dá para adiar nem remover</span>
          </span>
        ) : (
          <>
            <SnoozeMenu
              label={`${snoozeTitle}: ${title}`}
              title={snoozeTitle}
              timeZone={timeZone}
              onSnooze={onSnooze}
              triggerClassName={ICON_BUTTON}
            >
              <Icon name="clock" size={16} strokeWidth={2} />
            </SnoozeMenu>
            <IconButton
              icon="trash"
              title="Remover"
              about={title}
              onClick={onRemove}
            />
          </>
        )}
      </div>
    </li>
  );
}

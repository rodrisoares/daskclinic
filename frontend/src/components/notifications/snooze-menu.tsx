import { Popover } from '@base-ui/react/popover';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { FloatingPanel } from '@/components/layout/floating-panel';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { usePanelOpen } from '@/hooks/use-panel-open';
import {
  clockTime,
  dayOf,
  returnText,
  snoozeDays,
  snoozeOptions,
  snoozeProblem,
  timeZoneName,
} from '@/lib/notifications/notification-times';

/** Recebe o horário e o texto dele, como "amanhã, às 09:00". */
export type OnSnooze = (until: string, when: string) => void;

interface SnoozeMenuProps {
  /** O nome do botão e do menu, para o leitor de tela. */
  label: string;
  timeZone: string;
  onSnooze: OnSnooze;
  title?: string;
  disabled?: boolean;
  triggerClassName: string;
  side?: 'top' | 'bottom';
  children: ReactNode;
}

const OPTION =
  'flex w-full rounded-md px-2.5 text-left text-sm -outline-offset-2 hover:bg-nav-hover';

/** O botão "Adiar", com as duas opções prontas e a data e a hora livres. */
export function SnoozeMenu({
  label,
  timeZone,
  onSnooze,
  title,
  disabled,
  triggerClassName,
  side = 'bottom',
  children,
}: SnoozeMenuProps) {
  const [open, setOpen] = usePanelOpen();
  // A hora de quando o menu abriu: as opções não mudam debaixo do dedo.
  const [openedAt, setOpenedAt] = useState(0);
  const [custom, setCustom] = useState(false);

  const snooze = (until: string) => {
    setOpen(false);
    onSnooze(until, returnText(until, dayOf(clockTime(openedAt, timeZone))));
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setOpenedAt(Date.now());
          setCustom(false);
        }
        setOpen(next);
      }}
    >
      <Popover.Trigger
        aria-label={label}
        title={title}
        disabled={disabled}
        className={triggerClassName}
      >
        {children}
      </Popover.Trigger>
      <FloatingPanel
        label={label}
        side={side}
        align="end"
        sideOffset={6}
        className="w-[272px]"
      >
        <p className="mb-1 border-b border-overlay-divider px-2.5 py-2 text-xs font-semibold tracking-[.04em] text-subtle uppercase">
          Adiar até
        </p>
        {custom ? (
          <CustomTime
            timeZone={timeZone}
            openedAt={openedAt}
            onCancel={() => setCustom(false)}
            onSnooze={snooze}
          />
        ) : (
          <ul className="flex flex-col gap-px">
            {snoozeOptions(openedAt, timeZone).map((option) => (
              <li key={option.label}>
                <button
                  type="button"
                  onClick={() => snooze(option.until)}
                  className={`${OPTION} flex-col gap-px py-2`}
                >
                  <span className="font-medium">{option.label}</span>
                  <span className="text-xs text-subtle">{option.detail}</span>
                </button>
              </li>
            ))}
            <li className="mt-1 border-t border-overlay-divider pt-1">
              <button
                type="button"
                onClick={() => setCustom(true)}
                className={`${OPTION} items-center gap-2 py-[9px] font-medium`}
              >
                <Icon name="calendar" size={16} strokeWidth={2} />
                Escolher data e hora…
              </button>
            </li>
          </ul>
        )}
      </FloatingPanel>
    </Popover.Root>
  );
}

const INPUT =
  'h-[38px] w-full min-w-0 rounded-lg border border-input-border bg-surface-input px-2 text-base font-normal text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring md:text-sm';

interface CustomTimeProps {
  timeZone: string;
  openedAt: number;
  onCancel: () => void;
  onSnooze: (until: string) => void;
}

function CustomTime({
  timeZone,
  openedAt,
  onCancel,
  onSnooze,
}: CustomTimeProps) {
  const [value, setValue] = useState({ date: '', time: '' });
  const [problem, setProblem] = useState<string | null>(null);
  const noteId = useId();
  const { min, max } = snoozeDays(openedAt, timeZone);
  const change = (next: Partial<typeof value>) => {
    setValue({ ...value, ...next });
    setProblem(null);
  };

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const found = snoozeProblem(value, Date.now(), timeZone);
        if (found) setProblem(found);
        else onSnooze(`${value.date}T${value.time}`);
      }}
      className="flex flex-col gap-2.5 px-2.5 pt-2 pb-1.5"
    >
      <div className="grid grid-cols-[1.25fr_1fr] gap-2">
        <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">
          Data
          <input
            type="date"
            autoFocus
            value={value.date}
            min={min}
            max={max}
            aria-describedby={noteId}
            onChange={(event) => change({ date: event.target.value })}
            className={INPUT}
          />
        </label>
        <label className="flex min-w-0 flex-col gap-1.5 text-[13px] font-medium">
          Hora
          <input
            type="time"
            value={value.time}
            aria-describedby={noteId}
            onChange={(event) => change({ time: event.target.value })}
            className={INPUT}
          />
        </label>
      </div>
      <span id={noteId} className="text-xs leading-[1.4] text-subtle">
        {timeZoneName(timeZone)}. De 5 minutos a 90 dias.
      </span>
      {problem && (
        <span
          role="alert"
          className="text-[13px] leading-[1.4] font-medium text-error-text"
        >
          {problem}
        </span>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" size="sm">
          Adiar
        </Button>
      </div>
    </form>
  );
}

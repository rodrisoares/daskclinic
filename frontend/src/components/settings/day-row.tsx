import { useId } from 'react';
import { Icon } from '@/components/icon';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { StatusTag } from '@/components/ui/status-tag';
import {
  canAddBreak,
  dayName,
  onDay,
  withBreak,
} from '@/lib/clinic-settings/clinic-hours';
import type {
  Period,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import { joinPeriods } from '@/lib/professionals/schedule';
import { cn } from '@/lib/utils';

const TIME =
  'h-11 min-w-0 rounded-[9px] border border-input-border bg-surface-input px-2 text-base max-[359px]:px-1 text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring disabled:cursor-not-allowed disabled:bg-input-disabled disabled:text-subtle aria-invalid:border-input-border-error md:h-9 md:text-sm';

function PeriodInputs({
  label,
  period,
  invalid,
  readOnly,
  describedBy,
  onChange,
  onRemove,
  removeLabel,
  verbs: [starts, ends],
}: {
  label: string;
  period: Period;
  invalid: boolean;
  readOnly: boolean;
  describedBy: string | undefined;
  onChange: (period: Period) => void;
  onRemove?: () => void;
  removeLabel: string;
  verbs: DayTexts['verbs'];
}) {
  const common = {
    type: 'time',
    disabled: readOnly,
    'aria-invalid': invalid || undefined,
    'aria-describedby': describedBy,
    className: TIME,
  };
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-[11px] max-[359px]:gap-1 border border-surface-border bg-surface-raised p-[3px]">
      <input
        {...common}
        aria-label={`${label}: ${starts} às`}
        value={period.opensAt}
        onChange={({ target }) =>
          onChange({ ...period, opensAt: target.value })
        }
      />
      <span className="text-[13px] text-subtle">às</span>
      <input
        {...common}
        aria-label={`${label}: ${ends} às`}
        value={period.closesAt}
        onChange={({ target }) =>
          onChange({ ...period, closesAt: target.value })
        }
      />
      {onRemove && !readOnly && (
        <button
          type="button"
          aria-label={removeLabel}
          onClick={onRemove}
          className="flex size-11 flex-none items-center justify-center rounded-md text-subtle hover:bg-surface-hover md:size-8"
        >
          <Icon name="close" size={16} strokeWidth={2} />
        </button>
      )}
    </span>
  );
}

/** O que muda entre o horário da clínica e a grade de alguém. */
export interface DayTexts {
  /** O nome da chave, depois do dia. */
  toggle: string;
  /** Ao lado da chave. */
  on: string;
  off: string;
  /** Como o período começa e termina, para o leitor de tela. */
  verbs: [string, string];
}

/** Um dia da semana: a chave, os períodos e o intervalo. */
export function DayRow({
  day: { weekday, periods },
  texts,
  problem,
  newDay,
  locked,
  isChanged,
  readOnly,
  onChange,
}: {
  day: WeekDay;
  texts: DayTexts;
  /** O que há de errado nos horários, ou vazio. */
  problem: string;
  /** Os períodos de um dia que acabou de ser ligado. */
  newDay: Period[];
  /** O dia não pode ser ligado, e por quê. */
  locked?: string;
  isChanged: boolean;
  readOnly: boolean;
  onChange: (periods: Period[]) => void;
}) {
  const id = useId();
  const name = dayName(weekday);
  const isOn = periods.length > 0;
  const isLocked = Boolean(locked) && !isOn;
  /** O botão do intervalo some ao ser clicado: o foco vai para a chave. */
  const changeBreak = (next: Period[]) => {
    onChange(next);
    document.getElementById(id)?.focus({ preventScroll: true });
  };
  return (
    <li className="flex min-h-[61px] flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-overlay-divider py-2.5">
      <span className="w-[72px] text-sm font-medium">{name}</span>
      <WriteSwitch
        id={id}
        on={isOn}
        disabled={isLocked}
        aria-label={`${name}: ${texts.toggle}`}
        onClick={() => onChange(isOn ? [] : newDay)}
      />
      <span
        className={cn(
          'text-[13px] text-subtle',
          isLocked ? 'whitespace-nowrap' : 'min-w-14',
        )}
      >
        {isOn ? texts.on : isLocked ? locked : texts.off}
      </span>
      {isOn && (
        <span className="flex min-w-0 flex-1 basis-[300px] flex-wrap items-center gap-2 max-md:basis-full">
          {periods.map((period, index) => (
            <PeriodInputs
              key={index}
              label={`${name}, período ${index + 1}`}
              verbs={texts.verbs}
              period={period}
              invalid={problem !== ''}
              describedBy={problem ? `${id}-error` : undefined}
              readOnly={readOnly}
              onChange={(next) =>
                onChange(
                  periods.map((other, place) =>
                    place === index ? next : other,
                  ),
                )
              }
              onRemove={
                index > 0
                  ? () => changeBreak(joinPeriods(periods, index))
                  : undefined
              }
              removeLabel={`Tirar o intervalo ${onDay(weekday)}`}
            />
          ))}
          {canAddBreak(periods) && (
            <WriteButton
              variant="secondary"
              size="sm"
              icon="plus"
              aria-label={`Adicionar intervalo de 12:00 às 13:00 ${onDay(weekday)}`}
              className="border-dashed max-md:h-11"
              onClick={() => changeBreak(withBreak(periods))}
            >
              Intervalo
            </WriteButton>
          )}
        </span>
      )}
      {isChanged && <StatusTag tone="warning">Alterado</StatusTag>}
      {problem && (
        <span
          id={`${id}-error`}
          role="alert"
          className="basis-full text-[13px] font-medium text-error-text"
        >
          {problem}
        </span>
      )}
    </li>
  );
}

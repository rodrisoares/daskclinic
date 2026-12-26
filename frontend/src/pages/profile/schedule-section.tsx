import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { CHECK } from '@/components/form/control-styles';
import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { dayName, samePeriods } from '@/lib/clinic-settings/clinic-hours';
import type { Period } from '@/lib/clinic-settings/clinic-settings-api';
import { myProfessionalApi } from '@/lib/professionals/professionals-api';
import type { MyProfessionalView } from '@/lib/professionals/professionals-api';
import {
  clinicWeekText,
  dayTimesProblem,
  defaultDay,
  hoursText,
  toDayTimes,
  toPeriods,
} from '@/lib/professionals/schedule';
import type { DayTimes } from '@/lib/professionals/schedule';
import { useSaveMyProfessional } from '@/lib/professionals/use-professionals';
import { useReadOnly } from '@/lib/subscription/read-only';
import { cn } from '@/lib/utils';
import { MyProfessionalSection } from './my-professional-section';

const TIME =
  'h-11 w-full min-w-0 rounded-lg border border-input-border bg-surface-input px-2 text-base text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring disabled:cursor-not-allowed disabled:bg-input-disabled disabled:text-subtle aria-invalid:border-input-border-error md:h-9 md:text-sm';

/** As colunas, quando cabem lado a lado. */
const COLUMNS =
  '@min-[700px]:grid-cols-[80px_56px_108px_108px_minmax(220px,1fr)_120px]';

const Cell = ({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) => (
  <span className={cn('flex min-w-0 flex-col gap-1', className)}>
    <span
      aria-hidden="true"
      className="text-xs text-subtle @min-[700px]:hidden"
    >
      {label}
    </span>
    {children}
  </span>
);

function DayLine({
  weekday,
  day,
  clinic,
  readOnly,
  onChange,
}: {
  weekday: number;
  day: DayTimes;
  clinic: Period[];
  readOnly: boolean;
  onChange: (day: DayTimes) => void;
}) {
  const id = useId();
  const name = dayName(weekday);
  const { on } = day;
  const problem = dayTimesProblem(day, clinic);
  // Um dia que a clínica fechou ainda pode ser desmarcado.
  const isClosed = clinic.length === 0;
  const time = (
    label: string,
    value: string,
    change: (value: string) => Partial<DayTimes>,
  ) => (
    <input
      type="time"
      aria-label={`${name}: ${label}`}
      value={value}
      disabled={!on || readOnly}
      aria-invalid={problem ? true : undefined}
      aria-describedby={problem ? `${id}-error` : undefined}
      onChange={({ target }) => onChange({ ...day, ...change(target.value) })}
      className={TIME}
    />
  );
  const summary = on
    ? problem
      ? 'Confira os horários'
      : hoursText(toPeriods(day))
    : isClosed
      ? 'Clínica fechada'
      : 'Não atende';
  const narrowOff = !on && '@max-[699px]:hidden';
  return (
    <li
      className={cn(
        'grid grid-cols-2 items-center gap-x-3 gap-y-2.5 border-t border-overlay-divider px-3 py-2.5 @min-[700px]:min-h-[55px] @min-[700px]:py-[9px]',
        COLUMNS,
        !on && 'bg-surface-raised',
      )}
    >
      <span className="flex min-h-9 items-center gap-2.5 @min-[700px]:contents">
        <input
          id={id}
          type="checkbox"
          aria-label={`${name}: atende`}
          checked={on}
          disabled={readOnly || (isClosed && !on)}
          onChange={({ target }) =>
            onChange(
              target.checked
                ? toDayTimes(defaultDay(clinic))
                : { ...day, on: false },
            )
          }
          className={cn(CHECK, 'mt-0 @min-[700px]:order-2')}
        />
        <label
          htmlFor={id}
          className="cursor-pointer py-2 text-sm font-medium @min-[700px]:order-1 @min-[700px]:py-0"
        >
          {name}
        </label>
      </span>
      <span
        className={cn(
          'text-sm @max-[699px]:text-right @min-[700px]:order-6',
          !on && 'text-subtle',
        )}
      >
        {summary}
      </span>
      <Cell label="Início" className={cn('@min-[700px]:order-3', narrowOff)}>
        {time('início', day.start, (start) => ({ start }))}
      </Cell>
      <Cell label="Fim" className={cn('@min-[700px]:order-4', narrowOff)}>
        {time('fim', day.end, (end) => ({ end }))}
      </Cell>
      <Cell
        label="Intervalo"
        className={cn(
          'col-span-2 @min-[700px]:order-5 @min-[700px]:col-span-1',
          narrowOff,
        )}
      >
        {day.breaks.map((pause, index) => {
          const which = day.breaks.length > 1 ? ` ${index + 1}` : '';
          const change = (next: Partial<typeof pause>) => ({
            breaks: day.breaks.map((other, place) =>
              place === index ? { ...other, ...next } : other,
            ),
          });
          return (
            <span key={index} className="flex items-center gap-1.5">
              {time(`início do intervalo${which}`, pause.from, (from) =>
                change({ from }),
              )}
              <span aria-hidden="true">–</span>
              {time(`fim do intervalo${which}`, pause.to, (to) =>
                change({ to }),
              )}
            </span>
          );
        })}
      </Cell>
      {problem && (
        <span
          id={`${id}-error`}
          role="alert"
          className="col-span-full text-[13px] font-medium text-error-text @min-[700px]:order-7"
        >
          {problem}
        </span>
      )}
    </li>
  );
}

function ScheduleForm({
  view: { professional, clinicWeek },
}: {
  view: MyProfessionalView;
}) {
  const save = useSaveMyProfessional();
  const { isReadOnly } = useReadOnly();
  /** Só os dias em que a pessoa mexeu, por dia da semana. */
  const [draft, setDraft] = useState<Record<number, DayTimes>>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const [done, setDone] = useState(false);
  const clinicDay = (weekday: number) => clinicWeek[weekday - 1].periods;
  const days = professional.week.map(({ weekday, periods }) => ({
    weekday,
    saved: periods,
    day: draft[weekday] ?? toDayTimes(periods),
  }));
  const wrong = days.find(({ weekday, day }) =>
    dayTimesProblem(day, clinicDay(weekday)),
  );
  const changed = days.filter(
    ({ weekday, saved, day }) =>
      dayTimesProblem(day, clinicDay(weekday)) !== '' ||
      !samePeriods(saved, toPeriods(day)),
  );

  const submit = async () => {
    if (saving) return;
    if (wrong) {
      setFailure(
        `Corrija ${dayName(wrong.weekday)}: ${dayTimesProblem(wrong.day, clinicDay(wrong.weekday)).toLowerCase()}`,
      );
      return;
    }
    setFailure('');
    if (changed.length === 0) {
      setDraft({});
      setDone(true);
      return;
    }
    setSaving(true);
    try {
      await save(() =>
        myProfessionalApi.save({
          week: changed.map(({ weekday, day }) => ({
            weekday,
            periods: toPeriods(day),
          })),
        }),
      );
      setDraft({});
      setDone(true);
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="@container flex min-w-0 flex-col gap-[18px]">
      <Notice>
        Sempre dentro do horário da clínica: {clinicWeekText(clinicWeek)}.
      </Notice>
      <div className="overflow-hidden rounded-xl border border-surface-border">
        <div
          aria-hidden="true"
          className={cn(
            'hidden gap-x-3 bg-surface-raised px-3 py-[9px] text-xs font-semibold text-subtle @min-[700px]:grid',
            COLUMNS,
          )}
        >
          {['Dia', 'Atende', 'Início', 'Fim', 'Intervalo', 'Resumo'].map(
            (title) => (
              <span key={title}>{title}</span>
            ),
          )}
        </div>
        <ul
          aria-label="Grade de horários por dia"
          className="@max-[699px]:[&>li:first-child]:border-t-0"
        >
          {days.map(({ weekday, day }) => (
            <DayLine
              key={weekday}
              weekday={weekday}
              day={day}
              clinic={clinicDay(weekday)}
              readOnly={isReadOnly || saving}
              onChange={(next) => {
                setDraft((before) => ({ ...before, [weekday]: next }));
                setFailure('');
                setDone(false);
              }}
            />
          ))}
        </ul>
      </div>
      {failure && <Notice tone="error">{failure}</Notice>}
      <div role="status" className="empty:hidden">
        {done && (
          <Notice tone="success">
            <strong className="block font-semibold">Grade salva.</strong>A nova
            grade vale para os próximos agendamentos. A mudança ficou na
            auditoria.
          </Notice>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-overlay-divider pt-3.5">
        <WriteButton
          size="md"
          loading={saving}
          loadingText="Salvando..."
          className="max-md:h-12 max-md:w-full"
          onClick={() => void submit()}
        >
          Salvar a grade
        </WriteButton>
        <span className="text-[13px] text-subtle">
          As mudanças valem para os próximos agendamentos.
        </span>
      </div>
      {changed.length > 0 && (
        <UnsavedGuard
          asking={false}
          busy={saving}
          onDiscard={() => setDraft({})}
          onKeepEditing={() => undefined}
        />
      )}
    </div>
  );
}

/** Meu perfil › Grade de horários. */
export const ScheduleSection = () => (
  <MyProfessionalSection
    title="Grade de horários"
    description="Quando você atende. A agenda e o link público só oferecem horários dentro da grade."
    skeleton={[
      'h-[60px] md:h-[41px]',
      'h-[1350px] md:h-[1000px] xl:h-[420px]',
      'h-[53px]',
    ]}
  >
    {(view) => <ScheduleForm view={view} />}
  </MyProfessionalSection>
);

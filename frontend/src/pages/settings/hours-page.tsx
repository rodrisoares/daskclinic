import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import {
  canAddBreak,
  dayName,
  DEFAULT_PERIOD,
  draftedHours,
  EMPTY_HOURS_DRAFT,
  hoursChanges,
  onDay,
  periodsProblem,
  withBreak,
  withoutBreak,
} from '@/lib/clinic-settings/clinic-hours';
import type { HoursDraft } from '@/lib/clinic-settings/clinic-hours';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type {
  ClinicHours,
  Period,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import { useClinicHours } from '@/lib/clinic-settings/use-clinic-settings';
import { useReadOnly } from '@/lib/subscription/read-only';
import { LocalHolidays, NationalHolidays, Recesses } from './closures-cards';
import type { AddFormHandle } from './closures-cards';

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
}: {
  label: string;
  period: Period;
  invalid: boolean;
  readOnly: boolean;
  describedBy: string | undefined;
  onChange: (period: Period) => void;
  onRemove?: () => void;
  removeLabel: string;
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
        aria-label={`${label}: abre às`}
        value={period.opensAt}
        onChange={({ target }) =>
          onChange({ ...period, opensAt: target.value })
        }
      />
      <span className="text-[13px] text-subtle">às</span>
      <input
        {...common}
        aria-label={`${label}: fecha às`}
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

function DayRow({
  day: { weekday, periods },
  isChanged,
  readOnly,
  onChange,
}: {
  day: WeekDay;
  isChanged: boolean;
  readOnly: boolean;
  onChange: (periods: Period[]) => void;
}) {
  const id = useId();
  const name = dayName(weekday);
  const isOpen = periods.length > 0;
  const problem = periodsProblem(periods);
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
        on={isOpen}
        aria-label={`${name}: clínica aberta`}
        onClick={() => onChange(isOpen ? [] : [DEFAULT_PERIOD])}
      />
      <span className="w-14 text-[13px] text-subtle">
        {isOpen ? 'Aberta' : 'Fechada'}
      </span>
      {isOpen && (
        <span className="flex min-w-0 flex-1 basis-[300px] flex-wrap items-center gap-2 max-md:basis-full">
          {periods.map((period, index) => (
            <PeriodInputs
              key={index}
              label={`${name}, período ${index + 1}`}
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
                index === 1
                  ? () => changeBreak(withoutBreak(periods))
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

function HoursForm({
  hours,
  save,
}: {
  hours: ClinicHours;
  save: ReturnType<typeof useClinicHours>['save'];
}) {
  const { isReadOnly } = useReadOnly();
  const [draft, setDraft] = useState<HoursDraft>(EMPTY_HOURS_DRAFT);
  const holidayForm = useRef<AddFormHandle>(null);
  const recessForm = useRef<AddFormHandle>(null);
  const view = draftedHours(hours, draft);
  const { rows, changes, changedDays, blocked } = hoursChanges(hours, draft);
  const change = (next: Partial<HoursDraft>) =>
    setDraft((previous) => ({ ...previous, ...next }));
  const { today } = hours;

  return (
    <>
      <SectionCard
        icon="clock"
        title="Horário de funcionamento"
        subtitle="Por dia da semana, com um ou dois períodos."
      >
        <ul className="flex flex-col">
          {view.week.map((day) => (
            <DayRow
              key={day.weekday}
              day={day}
              isChanged={changedDays.has(day.weekday)}
              readOnly={isReadOnly}
              onChange={(periods) =>
                change({ week: { ...draft.week, [day.weekday]: periods } })
              }
            />
          ))}
        </ul>
        <Notice>
          A agenda e o link público só oferecem horários dentro destes períodos.
          A grade de cada profissional fica sempre dentro deles: se o horário
          encolher, a parte da grade que sobrar deixa de valer, e você vê isso
          antes de salvar.
        </Notice>
      </SectionCard>
      <Notice tone="warning">
        <strong className="font-semibold">
          Só uma tarde ou só uma profissional?
        </strong>{' '}
        Use um bloqueio na{' '}
        <Link to="/app/agenda" className="font-semibold underline">
          Agenda
        </Link>
        . A recepção também cria bloqueios; o horário da clínica, os feriados e
        os recessos só os donos mudam.
      </Notice>
      <NationalHolidays
        holidays={view.nationalHolidays}
        today={today}
        readOnly={isReadOnly}
        onChange={(id, isClosed) =>
          change({
            nationalHolidays: { ...draft.nationalHolidays, [id]: isClosed },
          })
        }
      />
      <LocalHolidays
        ref={holidayForm}
        nationalHolidays={hours.nationalHolidays}
        holidays={view.localHolidays}
        today={today}
        readOnly={isReadOnly}
        onAdd={(holiday) =>
          change({ localHolidays: [...draft.localHolidays, holiday] })
        }
        onRemove={(id) =>
          change({
            localHolidays: draft.localHolidays.filter(
              (holiday) => holiday.id !== id,
            ),
            removedIds: [...draft.removedIds, id],
          })
        }
      />
      <Recesses
        ref={recessForm}
        recesses={view.recesses}
        today={today}
        readOnly={isReadOnly}
        onAdd={(recess) => change({ recesses: [...draft.recesses, recess] })}
        onRemove={(id) =>
          change({
            recesses: draft.recesses.filter((recess) => recess.id !== id),
            removedIds: [...draft.removedIds, id],
          })
        }
      />
      <SaveChanges
        changes={rows}
        effects={
          changedDays.size > 0
            ? [
                'A agenda e o link passam a oferecer só os horários novos, a partir de agora.',
              ]
            : []
        }
        acknowledge=""
        blocked={blocked}
        extra={
          <Notice tone="success">
            Nenhum agendamento marcado nem parte de grade fica de fora com essa
            mudança.
          </Notice>
        }
        onReview={() => {
          // Os dois avisam, e o foco fica no primeiro.
          const recess = recessForm.current?.hasLeftover();
          const holiday = holidayForm.current?.hasLeftover();
          return Promise.resolve(!recess && !holiday);
        }}
        onSave={async () => {
          await save(() => clinicSettingsApi.saveHours(changes));
          setDraft(EMPTY_HOURS_DRAFT);
          return true;
        }}
        savedMessage="Horários salvos. A mudança fica na auditoria, com o antes e o depois."
        onDiscard={() => setDraft(EMPTY_HOURS_DRAFT)}
      />
    </>
  );
}

function OwnerHoursPage() {
  const { query, save } = useClinicHours();
  return (
    <SettingsPage
      title="Horários e feriados"
      description="Quando a clínica atende. Antes de salvar, você vê quais agendamentos e quais partes das grades ficam de fora; nada é desmarcado sozinho."
      query={query}
      skeleton={{ mobile: [1230, 97, 763, 648], desktop: [620, 41, 428, 328] }}
    >
      {(hours) => <HoursForm hours={hours} save={save} />}
    </SettingsPage>
  );
}

/** Configurações › Horários e feriados. */
export function HoursPage() {
  return <OwnersOnly>{() => <OwnerHoursPage />}</OwnersOnly>;
}

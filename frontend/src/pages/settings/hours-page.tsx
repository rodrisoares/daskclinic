import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { DayRow } from '@/components/settings/day-row';
import type { DayTexts } from '@/components/settings/day-row';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import {
  DEFAULT_PERIOD,
  draftedHours,
  EMPTY_HOURS_DRAFT,
  hoursChanges,
  periodsProblem,
} from '@/lib/clinic-settings/clinic-hours';
import type { HoursDraft } from '@/lib/clinic-settings/clinic-hours';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type { ClinicHours } from '@/lib/clinic-settings/clinic-settings-api';
import { useClinicHours } from '@/lib/clinic-settings/use-clinic-settings';
import { scheduleCuts } from '@/lib/professionals/schedule';
import type { ScheduleCut } from '@/lib/professionals/schedule';
import { useReadOnly } from '@/lib/subscription/read-only';
import { LocalHolidays, NationalHolidays, Recesses } from './closures-cards';
import type { AddFormHandle } from './closures-cards';

const CLINIC_DAY: DayTexts = {
  toggle: 'clínica aberta',
  on: 'Aberta',
  off: 'Fechada',
  verbs: ['abre', 'fecha'],
};

/** Quem perde parte da grade com o horário novo, antes de salvar. */
function ScheduleCuts({ cuts }: { cuts: ScheduleCut[] }) {
  return (
    <Notice tone="warning">
      <strong className="font-semibold">
        {cuts.length === 1
          ? '1 grade perde horários.'
          : `${cuts.length} grades perdem horários.`}
      </strong>{' '}
      O que ficar fora do horário novo sai da grade de vez, e não volta sozinho
      se o horário aumentar de novo.
      <ul className="mt-1.5 flex flex-col gap-1.5 text-foreground">
        {cuts.map(({ professionalId, displayName, days }) => (
          <li key={professionalId} className="flex flex-col">
            <strong className="font-semibold wrap-anywhere">
              {displayName}
            </strong>
            {days.map(({ label, from, to }) => (
              <span key={label}>
                {label}: <s className="text-subtle">{from}</s> → {to}
              </span>
            ))}
          </li>
        ))}
      </ul>
    </Notice>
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
  const cuts =
    changedDays.size > 0 && !blocked
      ? scheduleCuts(hours.schedules, view.week)
      : [];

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
              texts={CLINIC_DAY}
              problem={periodsProblem(day.periods)}
              newDay={[DEFAULT_PERIOD]}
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
          cuts.length > 0 ? (
            <ScheduleCuts cuts={cuts} />
          ) : (
            <Notice tone="success">
              Nenhum agendamento marcado nem parte de grade fica de fora com
              essa mudança.
            </Notice>
          )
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

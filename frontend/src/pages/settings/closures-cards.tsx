import { useId, useImperativeHandle, useRef, useState } from 'react';
import type { ComponentProps, ReactNode, Ref, RefObject } from 'react';
import { SelectBox } from '@/components/form/choice-fields';
import { CONTROL } from '@/components/form/control-styles';
import { Field, FieldError } from '@/components/form/field';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { StatusTag } from '@/components/ui/status-tag';
import {
  holidayProblem,
  NOT_ADDED,
  recessProblem,
  recessText,
  weekdayOf,
} from '@/lib/clinic-settings/clinic-hours';
import type { NewHoliday, NewRecess } from '@/lib/clinic-settings/clinic-hours';
import type { HolidayScope } from '@/lib/clinic-settings/clinic-settings-api';
import { formatDate } from '@/lib/format/format';

const SHOWN_AT_FIRST = 5;
const OPTIONS = [
  { value: 'closed', label: 'Fecha' },
  { value: 'open', label: 'Abre' },
] as const;
const SCOPES: Record<HolidayScope, string> = {
  MUNICIPAL: 'Municipal',
  STATE: 'Estadual',
};

/** O que a tela pergunta ao cartão antes de salvar. */
export interface AddFormHandle {
  /** Se há algo preenchido que não entrou na lista. Aí, avisa e leva até ele. */
  hasLeftover: () => boolean;
}

function useLeftover(
  ref: Ref<AddFormHandle>,
  first: RefObject<HTMLInputElement | null>,
  isFilled: boolean,
  warn: (problem: string) => void,
) {
  useImperativeHandle(ref, () => ({
    hasLeftover: () => {
      if (!isFilled) return false;
      warn(NOT_ADDED);
      // No meio da tela, para a barra de salvar não cobrir.
      first.current?.scrollIntoView({ block: 'center' });
      first.current?.focus({ preventScroll: true });
      return true;
    },
  }));
}

const newId = () => `new-${crypto.randomUUID()}`;

const Row = ({ children }: { children: ReactNode }) => (
  <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-overlay-divider py-2">
    {children}
  </li>
);

const DateCells = ({ date }: { date: string }) => (
  <>
    <span className="w-24 text-sm font-medium tabular-nums">
      {formatDate(date)}
    </span>
    <span className="w-[34px] text-[13px] text-subtle">{weekdayOf(date)}</span>
  </>
);

const RemoveButton = ({
  what,
  onClick,
}: {
  /** O que sai, para o leitor de tela. */
  what: string;
  onClick: () => void;
}) => (
  <WriteButton
    variant="secondary"
    size="sm"
    className="max-md:h-11"
    onClick={onClick}
  >
    Remover<span className="sr-only"> {what}</span>
  </WriteButton>
);

const Input = ({
  label,
  className,
  ...input
}: ComponentProps<'input'> & { label: string }) => (
  <Field label={label} className={className}>
    {(attributes) => <input {...attributes} {...input} className={CONTROL} />}
  </Field>
);

/** Os campos de uma data nova, o botão e, embaixo, o que falta. */
function AddRow({
  problem,
  readOnly,
  onAdd,
  children,
}: {
  problem: string;
  readOnly: boolean;
  onAdd: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <form
      noValidate
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!readOnly) onAdd();
      }}
    >
      <div className="flex flex-wrap items-end gap-2.5">
        <fieldset disabled={readOnly} className="contents">
          {children}
        </fieldset>
        <WriteButton
          type={readOnly ? 'button' : 'submit'}
          variant="secondary"
          icon="plus"
          className="max-md:h-12 max-md:w-full"
        >
          Adicionar
        </WriteButton>
      </div>
      <FieldError id={id} message={problem} />
    </form>
  );
}

export function NationalHolidays({
  holidays,
  today,
  readOnly,
  onChange,
}: {
  holidays: { id: string; date: string; name: string; isClosed: boolean }[];
  today: string;
  readOnly: boolean;
  onChange: (id: string, isClosed: boolean) => void;
}) {
  const listId = useId();
  const [all, setAll] = useState(false);
  const nextYear = Number(today.slice(0, 4)) + 1;
  return (
    <SectionCard
      icon="calendar"
      title="Feriados nacionais"
      subtitle="Já vêm cadastrados. Fechado, o dia some da agenda e do link público."
    >
      <ul id={listId} className="flex flex-col">
        {holidays
          .slice(0, all ? undefined : SHOWN_AT_FIRST)
          .map(({ id, date, name, isClosed }) => (
            <Row key={id}>
              <DateCells date={date} />
              <span className="min-w-0 flex-1 basis-40 text-sm">{name}</span>
              <Segmented
                label={`${name}, ${formatDate(date)}: a clínica`}
                options={OPTIONS}
                value={isClosed ? 'closed' : 'open'}
                onChange={(value) => onChange(id, value === 'closed')}
                disabled={readOnly}
              />
            </Row>
          ))}
      </ul>
      {holidays.length > SHOWN_AT_FIRST && (
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={all}
          aria-controls={listId}
          className="self-start max-md:h-11"
          onClick={() => setAll(!all)}
        >
          {all
            ? 'Mostrar só os próximos'
            : `Ver todos até dezembro de ${nextYear}`}
        </Button>
      )}
    </SectionCard>
  );
}

const NO_HOLIDAY = { date: '', name: '', scope: 'MUNICIPAL' as HolidayScope };

export function LocalHolidays({
  ref,
  holidays,
  nationalHolidays,
  today,
  readOnly,
  onAdd,
  onRemove,
}: {
  ref: Ref<AddFormHandle>;
  holidays: NewHoliday[];
  nationalHolidays: { date: string }[];
  today: string;
  readOnly: boolean;
  onAdd: (holiday: NewHoliday) => void;
  onRemove: (id: string) => void;
}) {
  const [draft, setDraft] = useState(NO_HOLIDAY);
  const [problem, setProblem] = useState('');
  const dateRef = useRef<HTMLInputElement>(null);
  useLeftover(
    ref,
    dateRef,
    draft.date !== '' || draft.name.trim() !== '',
    setProblem,
  );
  const change = (next: Partial<typeof NO_HOLIDAY>) => {
    setDraft({ ...draft, ...next });
    setProblem('');
  };
  const add = () => {
    const wrong = holidayProblem(draft, today, [
      ...holidays,
      ...nationalHolidays,
    ]);
    setProblem(wrong);
    if (wrong) return;
    onAdd({ ...draft, id: newId(), name: draft.name.trim() });
    setDraft(NO_HOLIDAY);
    dateRef.current?.focus();
  };
  return (
    <SectionCard
      icon="pin"
      title="Feriados da cidade e do estado"
      subtitle="Não vêm prontos: cadastre os da sua cidade e do seu estado. A clínica fica fechada nesses dias."
    >
      {holidays.length > 0 && (
        <ul className="flex flex-col">
          {holidays.map(({ id, date, name, scope }) => (
            <Row key={id}>
              <DateCells date={date} />
              <span className="min-w-0 flex-1 basis-40 text-sm wrap-anywhere">
                {name} <StatusTag>{SCOPES[scope]}</StatusTag>
              </span>
              <RemoveButton
                what={name}
                onClick={() => {
                  onRemove(id);
                  dateRef.current?.focus({ preventScroll: true });
                }}
              />
            </Row>
          ))}
        </ul>
      )}
      <AddRow problem={problem} readOnly={readOnly} onAdd={add}>
        <Input
          ref={dateRef}
          label="Data"
          type="date"
          min={today}
          max="9999-12-31"
          value={draft.date}
          onChange={({ target }) => change({ date: target.value })}
          className="flex-1 basis-36 md:max-w-40"
        />
        <Field label="Tipo" className="flex-1 basis-32 md:max-w-[140px]">
          {(attributes) => (
            <SelectBox
              {...attributes}
              value={draft.scope}
              onChange={({ target }) =>
                change({ scope: target.value as HolidayScope })
              }
            >
              {Object.entries(SCOPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectBox>
          )}
        </Field>
        <Input
          label="Nome do feriado"
          type="text"
          autoComplete="off"
          maxLength={80}
          placeholder="Ex.: Aniversário da cidade"
          value={draft.name}
          onChange={({ target }) => change({ name: target.value })}
          className="flex-[2] basis-56"
        />
      </AddRow>
    </SectionCard>
  );
}

const NO_RECESS = { startDate: '', endDate: '', name: '' };

export function Recesses({
  ref,
  recesses,
  today,
  readOnly,
  onAdd,
  onRemove,
}: {
  ref: Ref<AddFormHandle>;
  recesses: NewRecess[];
  today: string;
  readOnly: boolean;
  onAdd: (recess: NewRecess) => void;
  onRemove: (id: string) => void;
}) {
  const [draft, setDraft] = useState(NO_RECESS);
  const [problem, setProblem] = useState('');
  const startRef = useRef<HTMLInputElement>(null);
  useLeftover(
    ref,
    startRef,
    draft.startDate !== '' || draft.endDate !== '' || draft.name.trim() !== '',
    setProblem,
  );
  const change = (next: Partial<typeof NO_RECESS>) => {
    setDraft({ ...draft, ...next });
    setProblem('');
  };
  const add = () => {
    const wrong = recessProblem(draft, today, recesses);
    setProblem(wrong);
    if (wrong) return;
    onAdd({ ...draft, id: newId(), name: draft.name.trim() || 'Recesso' });
    setDraft(NO_RECESS);
    startRef.current?.focus();
  };
  return (
    <SectionCard
      icon="sun"
      title="Recesso"
      subtitle="Fecha a clínica toda por alguns dias, como no fim de ano. A agenda e o link não oferecem horários no período."
    >
      {recesses.length === 0 ? (
        <p className="text-sm text-subtle">Nenhum recesso marcado.</p>
      ) : (
        <ul className="flex flex-col">
          {recesses.map((recess) => (
            <Row key={recess.id}>
              <span className="min-w-0 flex-1 basis-48 text-sm wrap-anywhere">
                <strong className="font-semibold">{recessText(recess)}</strong>{' '}
                · {recess.name}
              </span>
              <RemoveButton
                what={`recesso ${recessText(recess)}`}
                onClick={() => {
                  onRemove(recess.id);
                  startRef.current?.focus({ preventScroll: true });
                }}
              />
            </Row>
          ))}
        </ul>
      )}
      <AddRow problem={problem} readOnly={readOnly} onAdd={add}>
        <Input
          ref={startRef}
          label="De"
          type="date"
          min={today}
          max="9999-12-31"
          value={draft.startDate}
          onChange={({ target }) => change({ startDate: target.value })}
          className="flex-1 basis-36 md:max-w-40"
        />
        <Input
          label="Até"
          type="date"
          min={draft.startDate || today}
          max="9999-12-31"
          value={draft.endDate}
          onChange={({ target }) => change({ endDate: target.value })}
          className="flex-1 basis-36 md:max-w-40"
        />
        <Input
          label="Motivo"
          type="text"
          autoComplete="off"
          maxLength={80}
          placeholder="Ex.: Recesso de fim de ano"
          value={draft.name}
          onChange={({ target }) => change({ name: target.value })}
          className="flex-[2] basis-56"
        />
      </AddRow>
    </SectionCard>
  );
}

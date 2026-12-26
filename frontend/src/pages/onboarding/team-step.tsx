import { useEffect, useId, useRef } from 'react';
import { DraftTextField } from '@/components/form/draft-text-field';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/segmented';
import { StatusTag } from '@/components/ui/status-tag';
import type { OnboardingView } from '@/lib/onboarding/onboarding-api';
import {
  costText,
  freeText,
  newPerson,
  seatsWith,
} from '@/lib/onboarding/onboarding-drafts';
import type { PersonRow, RowErrors } from '@/lib/onboarding/onboarding-drafts';
import { seatsText } from '@/lib/plan/plan-prices';
import type { ClinicRole } from '@/lib/session/session-api';
import { ROLE_NAMES } from '@/lib/team/people';
import { cn } from '@/lib/utils';
import { SeatsShort } from './seats-short';
import { PlainNote } from './step-parts';
import type { SaveOnboarding } from './wizard';

const ROLES = (['PROFESSIONAL', 'RECEPTION', 'OWNER'] as ClinicRole[]).map(
  (value) => ({ value, label: ROLE_NAMES[value] }),
);

const CHIP =
  'max-w-full rounded-full border px-2.5 py-1 text-xs leading-4 font-medium wrap-anywhere';
const CHIPS = {
  used: 'border-info-soft-border bg-brand-soft text-brand-soft-text',
  short: 'border-warning-soft-border bg-warning-soft text-warning-soft-text',
  free: 'border-dashed border-input-border bg-surface text-label',
};

function SeatsBox({
  view: { seats, attending },
  rows,
}: {
  view: OnboardingView;
  rows: PersonRow[];
}) {
  const id = useId();
  const { total, initial, others } = seats;
  const { used, asking, needed, lacking } = seatsWith(
    { seats, attending },
    rows,
  );
  const missing = needed - total;
  const chips = [
    ...(attending.alsoAttends ? [{ text: 'Você', kind: 'used' as const }] : []),
    ...others.map((text) => ({ text, kind: 'used' as const })),
    ...asking.map(({ key, name }) =>
      lacking.has(key)
        ? { text: `${name.trim()}, sem vaga`, kind: 'short' as const }
        : { text: name.trim(), kind: 'used' as const },
    ),
    ...Array.from({ length: Math.max(0, total - needed) }, () => ({
      ...{ text: 'Livre', kind: 'free' as const },
    })),
  ];
  // Muitas vagas livres não precisam de uma etiqueta cada.
  const shown = chips.slice(0, 24);
  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-2.5 rounded-xl border border-info-soft-border bg-info-soft px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-[9px] bg-brand-soft text-brand-soft-text"
        >
          <Icon name="patients" size={18} />
        </span>
        <h2
          id={id}
          className="min-w-0 flex-1 basis-36 text-[15px] font-semibold"
        >
          {used} de {seatsText(total)} em uso
          {attending.alsoAttends && others.length === 0 && ' (você)'}
        </h2>
        <span
          className={cn(
            CHIP,
            'border-info-soft-border bg-surface text-brand-soft-text first-letter:uppercase',
          )}
        >
          {freeText(total - used)}
        </span>
      </div>
      <p className="text-[13px] leading-normal text-label">
        Cada convite de profissional ocupa 1 vaga. Convite de recepção não
        ocupa.
      </p>
      <ul
        aria-label="Vagas com estes convites"
        className="flex flex-wrap gap-1.5"
      >
        {shown.map(({ text, kind }, index) => (
          <li key={index} className={cn(CHIP, CHIPS[kind])}>
            {text}
          </li>
        ))}
        {chips.length > shown.length && (
          <li className={cn(CHIP, CHIPS.free)}>
            e mais {chips.length - shown.length}
          </li>
        )}
      </ul>
      <p
        role="status"
        className="text-[13px] leading-normal font-medium text-label"
      >
        {missing > 0
          ? `Com estes convites, ${missing === 1 ? 'falta 1 vaga' : `faltam ${missing} vagas`}.`
          : `Com estes convites: ${needed} de ${seatsText(total)} em uso, ${freeText(-missing)}.`}
      </p>
      {total > initial && (
        <p className="text-[13px] leading-normal text-label">
          Você aumentou de {initial} para {seatsText(total)}.{' '}
          {costText(seats, total)}
        </p>
      )}
    </section>
  );
}

function PersonCard({
  row,
  lacks,
  errors = {},
  onChange,
  onRemove,
}: {
  row: PersonRow;
  lacks: boolean;
  errors?: RowErrors<string>[string];
  onChange: (changes: Partial<PersonRow>) => void;
  onRemove: () => void;
}) {
  const name = row.name.trim();
  const tag = lacks
    ? 'Sem vaga livre'
    : {
        PROFESSIONAL: 'Ocupa 1 vaga',
        RECEPTION: 'Não ocupa vaga',
        OWNER: 'Só ocupa vaga se atender',
      }[row.role];
  return (
    <li
      data-row={row.key}
      className="flex flex-wrap items-start gap-2.5 rounded-xl border border-surface-border px-3.5 py-3"
    >
      <DraftTextField
        label="Nome"
        value={row.name}
        error={errors.name ?? ''}
        onChange={(value) => onChange({ name: value })}
        className="min-w-0 flex-1 basis-[150px]"
      />
      <DraftTextField
        label="E-mail"
        value={row.email}
        error={errors.email ?? ''}
        onChange={(value) => onChange({ email: value })}
        className="min-w-0 flex-[1.4] basis-[200px]"
      />
      <div className="flex basis-full flex-wrap items-center gap-2.5">
        <Segmented
          label={`Papel de ${name || 'nova pessoa'}`}
          options={ROLES}
          value={row.role}
          onChange={(role) => onChange({ role })}
          className="max-[359px]:*:px-1.5"
        />
        <Button
          variant="secondary"
          aria-label={`Tirar ${name || 'esta pessoa'} da lista`}
          className="size-11 px-0 text-label md:size-[38px]"
          onClick={onRemove}
        >
          <Icon name="trash" size={17} strokeWidth={2} />
        </Button>
        <StatusTag
          tone={
            lacks ? 'warning' : row.role === 'PROFESSIONAL' ? 'info' : 'neutral'
          }
          className="sm:ml-auto"
        >
          {tag}
        </StatusTag>
      </div>
    </li>
  );
}

export function TeamStep({
  view,
  rows,
  errors,
  seatsError,
  save,
  refetch,
  onChange,
}: {
  view: OnboardingView;
  rows: PersonRow[];
  errors: RowErrors<string>;
  seatsError?: string;
  save: SaveOnboarding;
  refetch: () => void;
  onChange: (rows: PersonRow[]) => void;
}) {
  const { seats, invites } = view;
  const { used, asking, needed, lacking, isShort } = seatsWith(view, rows);
  const list = useRef<HTMLUListElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const added = useRef<string | null>(null);
  useEffect(() => {
    if (!added.current) return;
    list.current
      ?.querySelector<HTMLInputElement>(`[data-row="${added.current}"] input`)
      ?.focus();
    added.current = null;
  }, [rows]);

  const free = Math.max(0, seats.total - used);
  const invitesText = `${asking.length === 1 ? '1 convite' : `${asking.length} convites`} de profissional`;
  const freeSeatsText =
    free === 0
      ? 'nenhuma vaga livre'
      : free === 1
        ? '1 vaga livre'
        : `${free} vagas livres`;

  return (
    <>
      <SeatsBox view={view} rows={rows} />
      {isShort && (
        <SeatsShort
          seats={seats}
          needed={needed}
          reason={`${invitesText} para ${freeSeatsText}. Aumente as vagas ou tire um convite.`}
          error={seatsError}
          save={save}
          refetch={refetch}
        />
      )}
      {invites.length > 0 && (
        <ul aria-label="Convites enviados" className="flex flex-col gap-2.5">
          {invites.map(({ id, name, email, role }) => (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3"
            >
              <span className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
                <span className="text-sm font-medium wrap-anywhere">
                  {name}
                </span>
                <span className="text-[13px] wrap-anywhere text-label">
                  {email} · {ROLE_NAMES[role]}
                </span>
              </span>
              <StatusTag tone="success">Convite enviado</StatusTag>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col items-start gap-2.5">
        {rows.length > 0 && (
          <ul ref={list} className="flex w-full flex-col gap-2.5">
            {rows.map((row) => (
              <PersonCard
                key={row.key}
                row={row}
                lacks={lacking.has(row.key)}
                errors={errors[row.key]}
                onChange={(changes) =>
                  onChange(
                    rows.map((other) =>
                      other.key === row.key ? { ...other, ...changes } : other,
                    ),
                  )
                }
                onRemove={() => {
                  onChange(rows.filter(({ key }) => key !== row.key));
                  // O botão clicado some com a linha.
                  addButton.current?.focus({ preventScroll: true });
                }}
              />
            ))}
          </ul>
        )}
        <Button
          ref={addButton}
          variant="secondary"
          size="sm"
          className="max-md:h-11"
          disabled={rows.length >= 50}
          onClick={() => {
            const person = newPerson();
            added.current = person.key;
            onChange([...rows, person]);
          }}
        >
          <Icon name="plus" size={16} strokeWidth={2} />
          Adicionar pessoa
        </Button>
      </div>
      <PlainNote>
        Cada pessoa recebe um convite por e-mail, que vale 7 dias, já com o
        papel escolhido. Use “{ROLE_NAMES.OWNER}” só para quem também é dono(a)
        da clínica.
      </PlainNote>
      {rows.some((row) => row.role === 'OWNER' && row.name.trim()) && (
        <Notice>
          <strong className="font-semibold">Quem entra como dono(a)</strong> vê
          e gerencia tudo na clínica, inclusive o financeiro. A titularidade
          continua com você: só titular altera o plano, muda as vagas e pede o
          cancelamento. Dá para transferir a titularidade depois, em
          Administração.
        </Notice>
      )}
    </>
  );
}

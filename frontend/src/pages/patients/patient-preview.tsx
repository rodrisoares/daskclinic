import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import { PatientChips } from '@/components/patients/patient-chips';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { SoonTag } from '@/components/ui/section-card';
import { UserAvatar } from '@/components/user-avatar';
import { applyMask } from '@/lib/format/masks';
import { patientPath } from '@/lib/patients/paths';
import {
  ageText,
  allergiesText,
  DUPLICATE_REASONS,
  guardianText,
  missingText,
  ORIGIN_LABELS,
  sinceText,
  sublineOf,
  tagNames,
} from '@/lib/patients/patient-texts';
import type { PatientRow } from '@/lib/patients/patients-api';
import { initialsOf, joinNames, personColor } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { PatientButtons } from './patient-table';
import type { PatientListActions } from './patient-table';

/** Um item da lista curta, com a prévia dele ao lado. */
export function PatientListItem({
  patient,
  on,
  onPick,
}: {
  patient: PatientRow;
  on: boolean;
  onPick: () => void;
}) {
  const { name, contactPhone, age } = patient;
  const details = [
    contactPhone && applyMask('phone', contactPhone),
    age !== null && ageText(age),
  ].filter(Boolean);
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        'flex w-full items-center gap-3 rounded-[10px] border-[1.5px] p-2.5 text-left text-[13px]',
        on
          ? 'border-brand bg-surface-active'
          : 'border-transparent hover:bg-surface-hover',
      )}
    >
      <UserAvatar
        initials={initialsOf(name)}
        color={personColor(patient.id)}
        className="size-[38px] text-[13px]"
      />
      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-sm font-medium wrap-anywhere">{name}</span>
          <PatientChips patient={patient} short />
        </span>
        <span className="text-subtle">{details.join(' · ')}</span>
      </span>
    </button>
  );
}

const BOX =
  'flex flex-wrap items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] leading-[1.45]';
const BOX_LINK = 'font-medium text-current underline hover:no-underline';

const Strong = ({ children }: { children: ReactNode }) => (
  <strong className="font-medium">{children}</strong>
);

/** Um quadro cujo dado ainda não existe. */
const SoonBox = ({ title }: { title: string }) => (
  <div className="flex min-w-0 flex-col items-start gap-1 rounded-[10px] bg-surface-raised-2 p-3">
    <span className="text-xs text-subtle">{title}</span>
    <SoonTag />
  </div>
);

const SoonSection = ({ title }: { title: string }) => (
  <section className="flex min-w-0 flex-col items-start gap-2">
    <h3 className="text-sm font-bold">{title}</h3>
    <SoonTag />
  </section>
);

/** Quem é o paciente escolhido na lista, sem sair dela. */
export function PatientPreview({
  patient,
  timeZone,
  canEdit,
  ...buttons
}: { patient: PatientRow; timeZone: string } & PatientListActions) {
  const { name, age, contactPhone, missing, duplicates, guardian } = patient;
  const allergies = allergiesText(patient.health);
  const rows: [string, string][] = [
    [
      'Celular',
      contactPhone ? applyMask('phone', contactPhone) : 'não informado',
    ],
    ['CPF', patient.cpf ? applyMask('cpf', patient.cpf) : 'não informado'],
    [
      'Origem',
      patient.origin ? ORIGIN_LABELS[patient.origin] : 'não informada',
    ],
    ['Etiquetas', tagNames(patient).join(', ') || 'nenhuma'],
  ];
  return (
    <aside
      aria-label="Prévia do paciente"
      className="sticky top-[calc(var(--shell-top)+64px)] flex min-w-0 flex-col gap-4 self-start px-5 py-5 xl:px-6"
    >
      <div className="flex flex-wrap items-center gap-3.5">
        <UserAvatar
          initials={initialsOf(name)}
          color={personColor(patient.id)}
          className="size-14 font-heading text-[19px] font-semibold"
        />
        <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-[3px]">
          <h2 className="font-heading text-xl leading-tight font-semibold wrap-anywhere">
            {name}
          </h2>
          <span className="text-[13px] wrap-anywhere text-subtle">
            {[
              age !== null && ageText(age),
              sinceText(patient.createdAt, timeZone),
              !patient.isMinor && sublineOf(patient, timeZone),
              !patient.isActive && 'cadastro inativo',
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && <PatientButtons {...{ patient, ...buttons }} />}
          {canEdit && (
            <Button variant="secondary" size="sm" disabled>
              Agendar <SoonTag />
            </Button>
          )}
          {contactPhone && (
            <a
              href={`https://wa.me/55${contactPhone}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonStyles({ variant: 'secondary', size: 'sm' })}
            >
              WhatsApp<span className="sr-only"> (abre em outra aba)</span>
            </a>
          )}
          <Link
            to={patientPath(patient.id)}
            className={buttonStyles({ size: 'sm' })}
          >
            Abrir página
          </Link>
        </div>
      </div>
      {allergies && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-[10px] border-[1.5px] border-error bg-error-soft p-3 text-error-soft-text"
        >
          <Icon name="alert" size={20} strokeWidth={2.2} />
          <strong className="min-w-0 text-[15px] wrap-anywhere">
            Alergia a {allergies}
          </strong>
        </div>
      )}
      {missing.length > 0 && (
        <div className={cn(BOX, 'bg-tag-warning-bg text-tag-warning-text')}>
          <span className="flex-[1_1_220px]">
            <Strong>Cadastro incompleto.</Strong> Falta: {missingText(missing)}.
          </span>
          {canEdit && (
            <WriteButton
              variant="link"
              size="sm"
              className="-my-1.5 text-current underline"
              onClick={() => buttons.onEdit(patient)}
            >
              Completar agora
            </WriteButton>
          )}
        </div>
      )}
      {duplicates.length > 0 && (
        <div
          className={cn(
            BOX,
            'border border-pro-laranja-ring bg-notice-laranja-bg text-notice-laranja-text',
          )}
        >
          <span className="flex-[1_1_220px] wrap-anywhere">
            <Strong>Possível duplicado:</Strong>{' '}
            {joinNames([name, ...duplicates.map((item) => item.name)])}{' '}
            {DUPLICATE_REASONS[duplicates[0].reason]}.
          </span>
          {canEdit && (
            <SoonLink className={BOX_LINK}>Comparar e juntar</SoonLink>
          )}
        </div>
      )}
      {patient.isMinor && guardian && (
        <div className={cn(BOX, 'bg-notice-lilas-bg text-notice-lilas-text')}>
          <span className="wrap-anywhere">
            <Strong>Menor de idade.</Strong> Responsável:{' '}
            {guardianText(guardian)}. O responsável assina os termos e recebe as
            mensagens.
          </span>
        </div>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
        <SoonBox title="Próximo horário" />
        {canEdit && <SoonBox title="Saldo pendente" />}
        <SoonBox title="Pacote" />
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <SoonSection title="Próximos horários" />
        <SoonSection title="Últimas visitas" />
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.5 border-t border-surface-border pt-3 text-[13px]">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-subtle">{label}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

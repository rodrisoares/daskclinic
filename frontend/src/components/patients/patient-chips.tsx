import { Icon } from '@/components/icon';
import { StatusTag } from '@/components/ui/status-tag';
import { allergiesText, chipsOf, tagNames } from '@/lib/patients/patient-texts';
import type { ChipTone } from '@/lib/patients/patient-texts';
import type { PatientRow } from '@/lib/patients/patients-api';
import { cn } from '@/lib/utils';

const TONES: Record<ChipTone, string> = {
  danger: 'bg-tag-danger-bg text-tag-danger-text',
  warning: 'bg-tag-warning-bg text-tag-warning-text',
  success: 'bg-tag-success-bg text-tag-success-text',
  neutral: 'bg-tag-neutral-bg text-tag-neutral-text',
  orange: 'bg-notice-laranja-bg text-notice-laranja-text',
  purple: 'bg-notice-lilas-bg text-notice-lilas-text',
};

/**
 * O que a clínica precisa ver num paciente: a alergia, o cadastro incompleto, o
 * menor de idade. Na lista curta, a alergia vem sem dizer a quê.
 */
export function PatientChips({
  patient,
  short = false,
}: {
  patient: PatientRow;
  short?: boolean;
}) {
  const allergies = allergiesText(patient.health);
  const chips = chipsOf(patient);
  if (!allergies && chips.length === 0) return null;
  return (
    <span className="flex min-w-0 flex-wrap gap-1">
      {allergies && (
        <StatusTag
          tone="danger"
          className="max-w-full rounded-[10px] px-[7px] py-0.5 whitespace-normal"
        >
          <Icon name="alert" size={11} strokeWidth={2.6} />
          <span className="min-w-0 wrap-anywhere">
            {short ? 'Alergia' : `Alergia: ${allergies}`}
          </span>
        </StatusTag>
      )}
      {chips.map(({ id, text, tone }) => (
        <StatusTag key={id} className={cn('px-[7px] py-0.5', TONES[tone])}>
          {text}
        </StatusTag>
      ))}
    </span>
  );
}

/** As etiquetas da clínica num paciente. */
export function PatientTags({ patient }: { patient: PatientRow }) {
  return (
    <span className="flex min-w-0 flex-wrap gap-1 max-md:justify-end">
      {tagNames(patient).map((name) => (
        <StatusTag
          key={name}
          className="max-w-full rounded-md px-[7px] py-0.5 font-normal whitespace-normal"
        >
          <span className="min-w-0 wrap-anywhere">{name}</span>
        </StatusTag>
      ))}
    </span>
  );
}

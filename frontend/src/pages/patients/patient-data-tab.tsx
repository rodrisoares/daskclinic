import type { ReactNode } from 'react';
import { WriteButton } from '@/components/subscription/write-button';
import { formatDate } from '@/lib/format/format';
import { applyMask } from '@/lib/format/masks';
import {
  ageText,
  ALLERGY_LABELS,
  capitalized,
  CONTRAINDICATION_LABELS,
  dateIn,
  guardianText,
  HIDDEN_HEALTH,
  SEX_LABELS,
  tagNames,
} from '@/lib/patients/patient-texts';
import type { PatientView } from '@/lib/patients/patients-api';
import { OriginText } from './patient-cards';

const NONE = 'Não informado';

/** Quem fez o cadastro e quando. */
function creationText(
  { createdBy, createdAt, origin }: PatientView,
  timeZone: string,
): string {
  const day = dateIn(createdAt, timeZone);
  if (createdBy) return `${createdBy}, em ${day}`;
  return origin === 'ONLINE_BOOKING'
    ? `A própria pessoa, pelo link do agendamento, em ${day}`
    : `Em ${day}`;
}

/** O cadastro inteiro, para consultar. */
export function PatientDataTab({
  patient,
  timeZone,
  withNotes,
  onEdit,
}: {
  patient: PatientView;
  timeZone: string;
  /** Para quem não tem a aba Resumo. */
  withNotes: boolean;
  onEdit?: () => void;
}) {
  const { birthDate, age, sex, phone, cpf, zipCode, guardian, health } =
    patient;
  const allergies = health && [
    ...health.allergies.map((item) => ALLERGY_LABELS[item]),
    ...(health.otherAllergies ? [capitalized(health.otherAllergies)] : []),
  ];
  const rows: [label: string, value: ReactNode, wide?: boolean][] = [
    ['Nome completo', patient.name],
    ['CPF', cpf ? applyMask('cpf', cpf) : NONE],
    [
      'Nascimento',
      birthDate
        ? `${formatDate(birthDate)}${age === null ? '' : ` (${ageText(age)})`}`
        : NONE,
    ],
    ['Sexo', sex ? SEX_LABELS[sex] : NONE],
    ['Celular', phone ? applyMask('phone', phone) : NONE],
    ['E-mail', patient.email ?? NONE],
    ['CEP', zipCode ? applyMask('cep', zipCode) : NONE],
    ['Endereço', patient.address ?? NONE],
    ['Origem', <OriginText key="origin" {...patient} />],
    ['Etiquetas', tagNames(patient).join(', ') || 'Nenhuma'],
    ['Quem cadastrou', creationText(patient, timeZone)],
    ...(guardian
      ? ([
          [
            'Responsável legal',
            `${guardianText(guardian)} · CPF ${applyMask('cpf', guardian.cpf)} · ${applyMask('phone', guardian.phone)}`,
          ],
        ] as [string, ReactNode][])
      : []),
    ...(allergies
      ? ([
          ['Alergias', allergies.join(', ') || 'Nenhuma informada'],
          [
            'Contraindicações',
            health.contraindications
              .map((item) => CONTRAINDICATION_LABELS[item])
              .join(', ') || 'Nenhuma informada',
          ],
        ] as [string, ReactNode][])
      : ([['Alergias e contraindicações', HIDDEN_HEALTH]] as [
          string,
          ReactNode,
        ][])),
    ...(withNotes
      ? ([['Observações', patient.notes ?? 'Sem observações.', true]] as [
          string,
          ReactNode,
          boolean,
        ][])
      : []),
  ];
  return (
    <>
      <div className="flex items-center gap-2.5">
        <h3 className="font-heading text-[15px] font-semibold">
          Dados do cadastro
        </h3>
        {onEdit && (
          <WriteButton
            variant="link"
            size="sm"
            className="ml-auto underline max-md:h-11"
            onClick={onEdit}
          >
            Editar
          </WriteButton>
        )}
      </div>
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-x-6 gap-y-3.5 text-sm">
        {rows.map(([label, value, isWide]) => (
          <div key={label} className={isWide ? 'col-span-full' : undefined}>
            <dt className="text-xs text-subtle">{label}</dt>
            <dd className="leading-normal wrap-anywhere whitespace-pre-line">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </>
  );
}

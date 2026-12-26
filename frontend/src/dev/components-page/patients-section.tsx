import { useState } from 'react';
import { ChoiceChip, ChoiceGroup } from '@/components/patients/choice-chips';
import { PatientChips, PatientTags } from '@/components/patients/patient-chips';
import {
  CpfOwnerNote,
  PhoneOwnersNote,
} from '@/components/patients/patient-notes';
import type { PatientRow } from '@/lib/patients/patients-api';
import { Card, Example } from './section';

const patient = (changes: Partial<PatientRow>): PatientRow => ({
  id: 'exemplo',
  name: 'Pessoa Exemplo',
  ...{ phone: null, contactPhone: null, cpf: null, birthDate: null, age: 16 },
  ...{ origin: null, referredBy: null, tags: [], noPromotions: false },
  ...{ isActive: true, missing: [], isMinor: false, guardian: null },
  ...{ guardianOf: [], birthday: null, duplicates: [], health: null },
  ...{ createdAt: '2026-01-01T12:00:00.000Z', createdVia: 'FULL' as const },
  createdBy: null,
  ...changes,
});

const EVERYTHING = patient({
  isActive: false,
  missing: ['CPF'],
  isMinor: true,
  birthday: '11/12',
  duplicates: [{ id: 'outra', name: 'Outra Pessoa', reason: 'PHONE' }],
  health: { allergies: ['LIDOCAINE', 'LATEX'], otherAllergies: null },
  tags: [
    { id: 'vip', name: 'VIP' },
    { id: 'corporal', name: 'Corporal' },
  ],
  noPromotions: true,
});
const OWNER = { id: 'exemplo', name: 'Pessoa Exemplo', isActive: true };

const TONES = [
  { tone: 'brand', label: 'Instagram' },
  { tone: 'danger', label: 'Látex' },
  { tone: 'warning', label: 'Diabetes' },
] as const;

/** As etiquetas, os botões de escolha e os avisos do cadastro de pacientes. */
export function PatientsSection() {
  const [on, setOn] = useState<readonly string[]>(['Látex']);
  const toggle = (label: string) =>
    setOn(
      on.includes(label) ? on.filter((item) => item !== label) : [...on, label],
    );
  return (
    <>
      <Card>
        <Example title="O que pede atenção">
          <PatientChips patient={EVERYTHING} />
        </Example>
        <Example title="Na lista curta">
          <PatientChips patient={EVERYTHING} short />
        </Example>
        <Example title="Etiquetas da clínica">
          <PatientTags patient={EVERYTHING} />
        </Example>
      </Card>
      <Card>
        <Example title="Botões de escolha">
          <ChoiceGroup label="Uma cor para cada pergunta" optional>
            {TONES.map(({ tone, label }) => (
              <ChoiceChip
                key={label}
                tone={tone}
                on={on.includes(label)}
                onClick={() => toggle(label)}
              >
                {label}
              </ChoiceChip>
            ))}
          </ChoiceGroup>
        </Example>
        <Example title="Avisos do cadastro" className="flex-col items-stretch">
          <CpfOwnerNote owner={OWNER} />
          <CpfOwnerNote owner={{ ...OWNER, isActive: false }} />
          <PhoneOwnersNote owners={[OWNER]} mode="full" />
          <PhoneOwnersNote owners={[OWNER]} mode="edit" />
        </Example>
      </Card>
    </>
  );
}

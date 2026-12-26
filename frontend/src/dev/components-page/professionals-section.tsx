import { useState } from 'react';
import {
  ProfessionalAvatar,
  ProfessionalPill,
} from '@/components/professionals/professional-avatar';
import { StepsEditor } from '@/components/protocol/steps-editor';
import { DayRow } from '@/components/settings/day-row';
import { useStepsEditor } from '@/hooks/use-steps-editor';
import type { Period } from '@/lib/clinic-settings/clinic-settings-api';
import { defaultDay, scheduleProblem } from '@/lib/professionals/schedule';
import { SERVICE_COLORS } from '@/lib/services/service-texts';
import { Card, Example } from './section';

const PEOPLE = SERVICE_COLORS.map(({ hex, name }) => ({
  id: hex,
  displayName: `Dra. ${name} Exemplo`,
  color: hex,
  photo: null,
}));
const OPEN: Period[] = [{ opensAt: '08:00', closesAt: '19:00' }];

/** Quem atende, a grade e os passos de um protocolo. */
export function ProfessionalsSection() {
  const [periods, setPeriods] = useState<Period[]>(defaultDay(OPEN));
  const editor = useStepsEditor({
    saved: [
      { text: 'Conferir a anamnese e os alertas de saúde.' },
      { text: 'Fotografar de frente.' },
    ],
    onSave: () => Promise.resolve(),
  });
  return (
    <>
      <Card>
        <Example title="Iniciais na cor da agenda">
          {PEOPLE.map((person) => (
            <ProfessionalAvatar
              key={person.id}
              professional={person}
              className="size-12 font-heading text-base"
            />
          ))}
        </Example>
        <Example title="Etiqueta com o nome">
          {PEOPLE.map((person) => (
            <ProfessionalPill key={person.id} professional={person} />
          ))}
        </Example>
        <Example title="Etiqueta menor, nas listas">
          {PEOPLE.map((person) => (
            <ProfessionalPill key={person.id} small professional={person} />
          ))}
        </Example>
      </Card>
      <Card>
        <Example title="Dia da grade" className="flex-col items-stretch">
          <ul>
            <DayRow
              day={{ weekday: 1, periods }}
              texts={{
                toggle: 'atende',
                on: 'Atende',
                off: 'Não atende',
                verbs: ['começa', 'termina'],
              }}
              problem={scheduleProblem(periods, OPEN)}
              newDay={defaultDay(OPEN)}
              isChanged={false}
              readOnly={false}
              onChange={setPeriods}
            />
          </ul>
        </Example>
        <Example title="Editar os passos" className="flex-col items-stretch">
          <StepsEditor
            editor={editor}
            emptyText="Nenhum passo."
            noteOf={(index) =>
              index === 1 && (
                <span className="text-xs text-warning-soft-text">
                  Na clínica: Fotografar os lábios.
                </span>
              )
            }
          />
        </Example>
      </Card>
    </>
  );
}

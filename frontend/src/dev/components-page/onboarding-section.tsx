import { useState } from 'react';
import { ColorDots } from '@/components/ui/color-dots';
import { LinkPreview } from '@/pages/onboarding/link-preview';
import { OptionCards, PlainNote } from '@/pages/onboarding/step-parts';
import { Card, Example } from './section';

const OPTIONS = [
  {
    value: 'one',
    label: 'Primeira escolha',
    detail: 'O que muda ao marcar esta.',
  },
  {
    value: 'two',
    label: 'Segunda escolha',
    detail: 'Uma explicação maior, que pode passar para a linha de baixo.',
  },
];
const DAY = [{ opensAt: '08:00', closesAt: '18:00' }];

export function OnboardingSection() {
  const [option, setOption] = useState('one');
  const [color, setColor] = useState('#1976D2');
  return (
    <Card>
      <Example
        title="Escolha com explicação"
        className="flex-col items-stretch"
      >
        <OptionCards
          name="exemplo"
          label="Escolha de exemplo"
          options={OPTIONS}
          value={option}
          onChange={setOption}
          className="grid gap-2.5 sm:grid-cols-2"
        />
        <OptionCards
          name="exemplo-erro"
          label="Escolha com erro"
          options={OPTIONS}
          value={null}
          error="Escolha uma das opções."
          onChange={() => undefined}
          className="grid gap-2.5 sm:grid-cols-2"
        />
      </Example>
      <Example title="Cores da agenda">
        <ColorDots label="Cor de exemplo" value={color} onChange={setColor} />
      </Example>
      <Example title="Nota sem cor" className="flex-col items-stretch">
        <PlainNote>Uma nota que não precisa de destaque.</PlainNote>
      </Example>
      <Example title="Prévia do link, sempre clara">
        <LinkPreview
          data={{
            ...{ name: 'Clínica Modelo', type: 'Estética facial e corporal' },
            ...{
              address: 'Centro · São Paulo, SP',
              instagram: 'clinicamodelo',
            },
            ...{ brandColor: '#1976D2', logoVersion: null },
            services: [
              { name: 'Limpeza de pele', minutes: 60, priceCents: 18_000 },
            ],
            week: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
              weekday,
              periods: weekday < 6 ? DAY : [],
            })),
            people: [{ name: 'Ana Lima', note: 'Biomédica', color: '#D6457A' }],
          }}
        />
      </Example>
    </Card>
  );
}

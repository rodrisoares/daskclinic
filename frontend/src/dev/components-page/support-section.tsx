import { useState } from 'react';
import { ChoiceCard, EffectBox } from '@/components/support/support-parts';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StepLine } from '@/components/ui/step-list';
import { ReadOnlyContext } from '@/lib/subscription/read-only';
import { CLOSED_TEXT } from '@/lib/support/support-texts';
import { Card, Example } from './section';

const PEOPLE = ['Ana Lima', 'Fernanda Lopes'];
/** Com as alterações liberadas, só o que é sempre fechado tem cadeado. */
const unlocked = {
  isReadOnly: false,
  isSupport: true,
  reason: CLOSED_TEXT,
  explain: () => undefined,
};

/** As peças do acesso de suporte. */
export function SupportSection() {
  const [person, setPerson] = useState(PEOPLE[0]);
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <Example title="Etapas ligadas" className="flex-col items-stretch">
        <StepLine
          label="Etapas de exemplo"
          steps={['Ver como', 'Motivo', 'Confirmar']}
          current={1}
        />
      </Example>
      <Example title="Escolha em cartões">
        {PEOPLE.map((name) => (
          <ChoiceCard
            key={name}
            name="pessoa-de-exemplo"
            checked={person === name}
            onChange={() => setPerson(name)}
          >
            <span className="text-sm font-medium">{name}</span>
          </ChoiceCard>
        ))}
        <ChoiceCard
          name="pessoa-de-exemplo"
          checked={false}
          disabled
          onChange={() => undefined}
        >
          <span className="text-sm font-medium">Um chamado</span>
        </ChoiceCard>
      </Example>
      <Example title="O que acontece ao confirmar">
        <EffectBox
          title="Ao encerrar"
          effects={['Os donos recebem o aviso no sino.']}
        />
      </Example>
      <Example title="Sempre fechado no acesso de suporte">
        <ReadOnlyContext value={unlocked}>
          <WriteButton closedInSupport>Mudar quantidade</WriteButton>
          <WriteButton variant="secondary">Convidar</WriteButton>
          <WriteSwitch closedInSupport on aria-label="Uma chave fechada" />
        </ReadOnlyContext>
      </Example>
      <Example title="Confirmação que exige uma escolha">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Abrir a confirmação
        </Button>
        <ConfirmDialog
          open={open}
          mustChoose
          icon="clock"
          title="O tempo do acesso acabou"
          description="O Esc e o clique fora não fecham."
          cancelLabel="Encerrar"
          confirmLabel="Renovar"
          onCancel={() => setOpen(false)}
          onConfirm={() => setOpen(false)}
        />
      </Example>
    </Card>
  );
}

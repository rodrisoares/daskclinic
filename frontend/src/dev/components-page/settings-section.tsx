import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AffixBox } from '@/components/form/affix-field';
import { StepsList } from '@/components/protocol/steps-editor';
import { Field } from '@/components/form/field';
import { SaveChanges } from '@/components/settings/save-changes';
import { ImagePicker } from '@/components/ui/image-picker';
import { useNotify } from '@/hooks/use-notify';
import { newValues } from '@/lib/services/service-draft';
import type { ServiceValues } from '@/lib/services/service-draft';
import {
  AgendaTimeBar,
  ServiceColorPicker,
} from '@/pages/services/service-parts';
import { Card, Example } from './section';

const SAVED = '15';

/** As peças das telas de Configurações. */
export function SettingsSection() {
  const notify = useNotify();
  const [saved, setSaved] = useState(SAVED);
  const [value, setValue] = useState(SAVED);
  return (
    <>
      <Card>
        <Example
          title="Campo com texto colado"
          className="flex-col items-stretch"
        >
          <Field label="Nome no link">
            {(attributes) => (
              <AffixBox
                {...attributes}
                prefix="daskclinic.com.br/"
                defaultValue="clinica-modelo"
              />
            )}
          </Field>
          <Field label="Com erro" error="Use de 5 a 60.">
            {(attributes) => (
              <AffixBox {...attributes} suffix="min antes" defaultValue="90" />
            )}
          </Field>
          <Field label="Desligado">
            {(attributes) => (
              <AffixBox {...attributes} prefix="R$" suffix="por mês" disabled />
            )}
          </Field>
        </Example>
      </Card>
      <Card>
        <Example title="Escolher uma imagem" className="flex-col items-stretch">
          <ImagePicker
            variant="secondary"
            size="sm"
            icon="upload"
            onPick={({ name }) => notify.info(`Escolhida: ${name}`)}
          >
            Enviar logo
          </ImagePicker>
        </Example>
      </Card>
      <Card>
        <Example
          title="Barra e janela de salvar"
          className="flex-col items-stretch"
        >
          <Field label="Mude para ver a barra">
            {(attributes) => (
              <AffixBox
                {...attributes}
                suffix="min antes"
                value={value}
                onChange={({ target }) => setValue(target.value)}
              />
            )}
          </Field>
          <SaveChanges
            changes={
              value === saved
                ? []
                : [
                    {
                      label: 'Aviso antes do horário',
                      from: `${saved} min`,
                      to: `${value} min`,
                    },
                  ]
            }
            effects={['Os próximos avisos usam a antecedência nova.']}
            acknowledge="Entendi o que muda."
            blocked={value === '' ? 'Escreva um valor para salvar.' : ''}
            onSave={() => {
              setSaved(value);
              return Promise.resolve(true);
            }}
            savedMessage="Exemplo salvo."
            onDiscard={() => setValue(saved)}
          />
        </Example>
      </Card>
      <ServiceExamples />
    </>
  );
}

/** As peças do cadastro de um serviço. */
function ServiceExamples() {
  const { control } = useForm<ServiceValues>({
    defaultValues: newValues(''),
  });
  return (
    <Card>
      <Example title="Cor do serviço" className="flex-col items-stretch">
        <ServiceColorPicker control={control} />
      </Example>
      <Example title="Tempo na agenda" className="flex-col items-stretch">
        <AgendaTimeBar
          durationMinutes="60"
          prepMinutes="15"
          waitStartMinutes="25"
          waitDurationMinutes="20"
        />
      </Example>
      <Example title="Passos do protocolo" className="flex-col items-stretch">
        <StepsList
          steps={[
            { text: 'Conferir a anamnese e os alertas de saúde.' },
            { text: 'Higienizar a pele.' },
          ]}
        />
      </Example>
    </Card>
  );
}

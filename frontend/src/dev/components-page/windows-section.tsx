import { useCallback, useState } from 'react';
import { z } from 'zod';
import { SwitchField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import {
  MaskedField,
  MoneyField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import type { Placement } from '@/components/ui/surface-styles';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import { money, phone, requiredText } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { Card, Example } from './section';

const schema = z.object({
  name: requiredText('Digite o nome.'),
  phone: phone('Digite o celular.'),
  price: money('Digite o valor.'),
  notes: z.string(),
  fail: z.boolean(),
});
const EMPTY = { name: '', phone: '', price: null, notes: '', fail: false };

/** O tempo que o salvar de mentira leva, em milissegundos. */
const SAVE_TIME = 900;

interface FormWindowProps {
  open: boolean;
  placement: Placement;
  onClose: () => void;
}

function FormWindow({ open, placement, onClose }: FormWindowProps) {
  const form = useZodForm(schema, EMPTY);
  const notify = useNotify();
  const { control, formState, reset } = form;
  const close = useCallback(() => {
    reset(EMPTY);
    onClose();
  }, [reset, onClose]);

  return (
    <Modal
      open={open}
      onClose={close}
      title="Novo paciente"
      subtitle="Clínica Modelo"
      placement={placement}
      dirty={formState.isDirty}
      busy={formState.isSubmitting}
      footer={
        <>
          <ModalCancel busy={formState.isSubmitting} />
          <Button
            type="submit"
            form="new-patient"
            loading={formState.isSubmitting}
            loadingText="Salvando..."
          >
            Salvar
          </Button>
        </>
      }
    >
      <Form
        id="new-patient"
        form={form}
        onSubmit={async ({ fail }) => {
          await new Promise((done) => setTimeout(done, SAVE_TIME));
          if (fail) {
            form.setError('root', {
              message: 'Já existe um cadastro com este celular.',
            });
            return;
          }
          close();
          notify.success('Dados salvos.');
        }}
      >
        <TextField control={control} name="name" label="Nome e sobrenome" />
        <MaskedField
          control={control}
          name="phone"
          label="Celular"
          mask="phone"
        />
        <MoneyField control={control} name="price" label="Valor" />
        <TextareaField
          control={control}
          name="notes"
          label="Observações"
          optional
        />
        <SwitchField
          control={control}
          name="fail"
          label="Falhar ao salvar"
          hint="Para ver o erro do formulário."
        />
      </Form>
    </Modal>
  );
}

export function WindowsSection() {
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState<Placement>('center');
  const [answer, setAnswer] = useState<string>();
  const { confirm, confirmation } = useConfirm();
  const close = useCallback(() => setOpen(false), []);

  const show = (next: Placement) => {
    setPlacement(next);
    setOpen(true);
  };
  const ask = async (danger: boolean) => {
    const confirmed = await confirm(
      danger
        ? {
            title: 'Desativar Carla Souza?',
            description: (
              <div className="flex flex-col gap-3.5">
                <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-foreground">
                  <li>O acesso cai na hora, em todos os aparelhos.</li>
                  <li>O histórico continua mostrando quem fez cada coisa.</li>
                </ul>
                <Notice>
                  Dá para reativar quando quiser, com o mesmo login e o
                  histórico.
                </Notice>
              </div>
            ),
            confirmLabel: 'Desativar agora',
            danger: true,
          }
        : {
            title: 'Enviar o convite de novo?',
            description: 'O convite anterior deixa de valer.',
            confirmLabel: 'Enviar',
          },
    );
    setAnswer(confirmed ? 'Confirmou.' : 'Cancelou.');
  };

  return (
    <Card>
      <Example title="Com formulário. No celular, as duas viram folha">
        <Button variant="secondary" onClick={() => show('center')}>
          Abrir a janela
        </Button>
        <Button variant="secondary" onClick={() => show('side')}>
          Abrir o painel lateral
        </Button>
      </Example>
      <Example title="Confirmação">
        <Button variant="secondary" onClick={() => void ask(false)}>
          Pergunta comum
        </Button>
        <Button variant="secondary" onClick={() => void ask(true)}>
          Pergunta de risco
        </Button>
        {answer && (
          <span role="status" className="text-sm text-subtle">
            {answer}
          </span>
        )}
      </Example>
      <FormWindow open={open} placement={placement} onClose={close} />
      {confirmation}
    </Card>
  );
}

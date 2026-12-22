import { useEffect } from 'react';
import { z } from 'zod';
import {
  CheckboxField,
  RadioField,
  SelectField,
  SwitchField,
} from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import {
  MaskedField,
  MoneyField,
  PasswordField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import {
  cpf,
  money,
  phone,
  requiredText,
  typedDate,
} from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { Card } from './section';

const schema = z.object({
  name: requiredText('Digite o nome.'),
  phone: phone('Digite o celular.'),
  cpf: cpf(),
  birth: typedDate('Digite o nascimento.'),
  day: z.string().min(1, 'Escolha o dia.'),
  price: money('Digite o valor.'),
  source: z.string().min(1, 'Escolha a origem.'),
  kind: z.string().min(1, 'Escolha o tipo.'),
  password: z.string().min(1, 'Digite a sua senha.'),
  notes: z.string().min(1, 'Escreva a observação.'),
  accepted: z.boolean().refine(Boolean, 'Marque para continuar.'),
  reminders: z.boolean().refine(Boolean, 'Ligue para continuar.'),
});

const EMPTY = {
  name: '',
  phone: '',
  cpf: '',
  birth: '',
  day: '',
  price: null,
  source: '',
  kind: '',
  password: '',
  notes: '',
  accepted: false,
  reminders: false,
};

/** Para o campo opcional também mostrar um erro. */
const WRONG = { ...EMPTY, cpf: '111.111.111-11' };

const FILLED = {
  name: 'Juliana Prado',
  phone: '(11) 98888-1234',
  cpf: '529.982.247-25',
  birth: '14/03/1990',
  day: '2026-12-21',
  price: 25000,
  source: 'instagram',
  kind: 'evaluation',
  password: 'senha-de-exemplo',
  notes: 'Prefere o período da manhã.',
  accepted: true,
  reminders: true,
};

type State = 'empty' | 'error' | 'disabled';

const VALUES = { empty: EMPTY, error: WRONG, disabled: FILLED };

const TITLES: Record<State, string> = {
  empty: 'Normal',
  error: 'Com erro',
  disabled: 'Desativado',
};

function FieldSet({ state }: { state: State }) {
  const disabled = state === 'disabled';
  const form = useZodForm(schema, VALUES[state]);
  const notify = useNotify();
  const { control, subscribe, trigger } = form;

  // Sem um envio, os erros não se atualizam sozinhos enquanto a pessoa digita.
  useEffect(() => {
    if (state !== 'error') return;
    void trigger();
    return subscribe({
      formState: { values: true },
      callback: () => void trigger(),
    });
  }, [state, subscribe, trigger]);

  const common = { control, disabled };
  return (
    <Card>
      <h3 className="font-heading text-base font-semibold">{TITLES[state]}</h3>
      <Form form={form} onSubmit={() => notify.success('Dados salvos.')}>
        <TextField
          {...common}
          name="name"
          label="Nome e sobrenome"
          placeholder="Como no documento"
        />
        <MaskedField
          {...common}
          name="phone"
          label="Celular"
          mask="phone"
          hint="Com DDD. É o do WhatsApp."
        />
        <MaskedField {...common} name="cpf" label="CPF" mask="cpf" optional />
        <MaskedField {...common} name="birth" label="Nascimento" mask="date" />
        <TextField {...common} name="day" label="Dia" type="date" />
        <MoneyField {...common} name="price" label="Valor" />
        <SelectField
          {...common}
          name="source"
          label="Origem"
          options={[
            { value: 'instagram', label: 'Instagram' },
            { value: 'referral', label: 'Indicação' },
            { value: 'google', label: 'Google' },
          ]}
        />
        <RadioField
          {...common}
          name="kind"
          label="Tipo"
          options={[
            { value: 'evaluation', label: 'Avaliação', detail: 'Sem custo' },
            { value: 'session', label: 'Sessão' },
          ]}
        />
        <PasswordField
          {...common}
          name="password"
          label="Senha"
          autoComplete="new-password"
        />
        <TextareaField {...common} name="notes" label="Observações" />
        <CheckboxField
          {...common}
          name="accepted"
          label="Também atende"
          hint="Ganha agenda e ocupa uma vaga."
        />
        <SwitchField
          {...common}
          name="reminders"
          label="Receber avisos"
          hint="Pelo WhatsApp."
        />
        {state === 'empty' && (
          <Button type="submit" className="self-start">
            Salvar
          </Button>
        )}
      </Form>
    </Card>
  );
}

export function FieldsSection() {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <FieldSet state="empty" />
      <FieldSet state="error" />
      <FieldSet state="disabled" />
    </div>
  );
}

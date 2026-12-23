import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { cpf, money, requiredText } from '@/lib/forms/schemas';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  CheckboxField,
  RadioField,
  SelectField,
  SwitchField,
} from './choice-fields';
import { Form } from './form';
import {
  MaskedField,
  MoneyField,
  PasswordField,
  TextareaField,
  TextField,
} from './text-fields';

const schema = z.object({
  name: requiredText('Digite o nome.'),
  cpf: cpf('Digite o CPF.'),
  birth: z.string(),
  price: money('Digite o valor.'),
  origin: z.string().min(1, 'Escolha a origem.'),
  kind: z.string().min(1, 'Escolha o tipo.'),
  terms: z.boolean().refine(Boolean, 'Marque para continuar.'),
  alerts: z.boolean(),
  notes: z.string(),
  password: z.string(),
});

const EMPTY = {
  name: '',
  cpf: '',
  birth: '',
  price: null,
  origin: '',
  kind: '',
  terms: false,
  alerts: true,
  notes: '',
  password: '',
};

type Values = z.output<typeof schema>;
const save = vi.fn<(values: Values) => void | Promise<void>>();
/** O formulário da tela, para o teste mexer nele por fora. */
const current = {} as { form: ReturnType<typeof useTestForm> };

function useTestForm() {
  return useZodForm(schema, EMPTY);
}

function TestForm({ disabled }: { disabled?: boolean }) {
  const form = useTestForm();
  useEffect(() => {
    current.form = form;
  }, [form]);
  const base = { control: form.control, disabled };
  return (
    <Form form={form} onSubmit={save}>
      <TextField {...base} name="name" label="Nome" hint="Como no documento." />
      <MaskedField {...base} name="cpf" label="CPF" mask="cpf" />
      <TextField {...base} name="birth" label="Retorno" type="date" optional />
      <MoneyField {...base} name="price" label="Valor" />
      <SelectField
        {...base}
        name="origin"
        label="Origem"
        options={[{ value: 'ig', label: 'Instagram' }]}
      />
      <RadioField
        {...base}
        name="kind"
        label="Tipo"
        hint="Dá para mudar depois."
        options={[
          { value: 'a', label: 'Avaliação', detail: 'Sem custo' },
          { value: 's', label: 'Sessão' },
        ]}
      />
      <CheckboxField {...base} name="terms" label="Aceita o termo" />
      <SwitchField {...base} name="alerts" label="Avisos" hint="WhatsApp." />
      <TextareaField {...base} name="notes" label="Observação" optional />
      <PasswordField
        {...base}
        name="password"
        label="Senha"
        autoComplete="new-password"
      />
      <button type="submit">Salvar</button>
    </Form>
  );
}

const user = userEvent.setup();
const submit = () => user.click(screen.getByRole('button', { name: 'Salvar' }));
const input = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

async function fill() {
  await user.type(input('Nome'), ' Ana ');
  await user.type(input('CPF'), '52998224725');
  await user.type(input('Valor'), '1234,5');
  await user.selectOptions(screen.getByLabelText('Origem'), 'ig');
  await user.click(screen.getByRole('radio', { name: /Sessão/ }));
  await user.click(screen.getByRole('checkbox', { name: 'Aceita o termo' }));
}

beforeEach(() => {
  save.mockReset();
});

describe('envio', () => {
  it('manda os valores limpos', async () => {
    render(<TestForm />);
    await fill();
    await user.click(screen.getByRole('switch', { name: 'Avisos' }));
    await submit();
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    expect(save.mock.calls[0][0]).toEqual({
      ...EMPTY,
      name: 'Ana',
      cpf: '52998224725',
      price: 123450,
      origin: 'ig',
      kind: 's',
      terms: true,
      alerts: false,
    });
  });

  it('com erro, não envia, mostra cada um e leva o foco ao primeiro', async () => {
    render(<TestForm />);
    await submit();
    expect(await screen.findByText('Digite o nome.')).toBeInTheDocument();
    for (const message of [
      'Digite o CPF.',
      'Digite o valor.',
      'Escolha a origem.',
      'Escolha o tipo.',
      'Marque para continuar.',
    ]) {
      expect(screen.getByText(message)).toBeInTheDocument();
    }
    expect(save).not.toHaveBeenCalled();
    expect(input('Nome')).toHaveFocus();
    expect(input('Nome')).toBeInvalid();
    expect(input('Nome')).toHaveAccessibleDescription(
      'Como no documento. Digite o nome.',
    );
  });

  it('o erro some assim que o campo fica certo', async () => {
    render(<TestForm />);
    await submit();
    await screen.findByText('Digite o nome.');
    await user.type(input('Nome'), 'A');
    await waitFor(() =>
      expect(screen.queryByText('Digite o nome.')).toBeNull(),
    );
  });

  it('enquanto salva, um segundo envio não passa', async () => {
    let finish: () => void = () => undefined;
    save.mockImplementation(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    render(<TestForm />);
    await fill();
    await submit();
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    await submit();
    await user.type(input('Nome'), '{Enter}');
    expect(save).toHaveBeenCalledOnce();
    await act(async () => {
      finish();
      await Promise.resolve();
    });
  });

  it('o erro do formulário todo aparece em cima, e a tela rola até ele', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(<TestForm />);
    expect(scroll).not.toHaveBeenCalled();
    act(() => current.form.setError('root', { message: 'CPF já cadastrado.' }));
    expect(screen.getByRole('alert')).toHaveTextContent('CPF já cadastrado.');
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    scroll.mockRestore();
  });
});

describe('campos', () => {
  it('a máscara entra ao digitar, e o cursor fica no lugar', async () => {
    render(<TestForm />);
    const field = input('CPF');
    await user.type(field, '52998224725');
    expect(field).toHaveValue('529.982.247-25');
    await user.type(field, '{Backspace}', {
      initialSelectionStart: 5,
      initialSelectionEnd: 5,
    });
    expect(field).toHaveValue('529.822.472-5');
    expect(field.selectionStart).toBe(3);
  });

  it('o valor é formatado ao sair e aceita só número', async () => {
    render(<TestForm />);
    const field = input('Valor');
    await user.type(field, 'a1234,567');
    expect(field).toHaveValue('1234,56');
    await user.tab();
    expect(field).toHaveValue('1.234,56');
    act(() => current.form.setValue('price', 900));
    expect(field).toHaveValue('9,00');
    act(() => current.form.reset());
    expect(field).toHaveValue('');
  });

  it('a senha aparece e some', async () => {
    render(<TestForm />);
    await user.type(input('Senha'), 'segredo');
    expect(input('Senha')).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Mostrar a senha' }));
    expect(input('Senha')).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Ocultar a senha' }));
    expect(input('Senha')).toHaveValue('segredo');
  });

  it('o opcional é dito no rótulo, e a data tem ano de 4 números', () => {
    render(<TestForm />);
    expect(input('Retorno (opcional)')).toHaveAttribute('max', '9999-12-31');
  });

  it('a chave liga pelo texto e pelo teclado', async () => {
    render(<TestForm />);
    const toggle = screen.getByRole('switch', { name: 'Avisos' });
    expect(toggle).toBeChecked();
    await user.click(screen.getByText('Avisos'));
    expect(toggle).not.toBeChecked();
    toggle.focus();
    await user.keyboard(' ');
    expect(toggle).toBeChecked();
  });

  it('desabilitados, nenhum aceita mudança', () => {
    render(<TestForm disabled />);
    const controls = [
      ...screen.getAllByRole('textbox'),
      ...screen.getAllByRole('radio'),
      screen.getByRole('combobox'),
      screen.getByRole('checkbox'),
      screen.getByRole('switch'),
      input('Senha'),
    ];
    for (const control of controls) expect(control).toBeDisabled();
  });
});

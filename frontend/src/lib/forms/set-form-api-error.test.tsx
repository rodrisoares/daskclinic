import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { TextField } from '@/components/form/text-fields';
import { ApiError } from '@/lib/api/api-error';
import { renderInRouter } from '@/test/render-in-router';
import { setFormApiError } from './set-form-api-error';
import { useZodForm } from './use-zod-form';

const schema = z.object({ name: z.string(), room: z.string() });

function Example({ error }: { error: unknown }) {
  const form = useZodForm(schema, { name: 'Ana', room: 'A' });
  return (
    <Form form={form} onSubmit={() => setFormApiError(form, error)}>
      <TextField control={form.control} name="name" label="Nome" />
      <TextField control={form.control} name="room" label="Sala" />
      <button type="submit">Salvar</button>
    </Form>
  );
}

const refused = (fields: Record<string, string[]>) =>
  new ApiError({
    code: 'VALIDATION_ERROR',
    message: 'room: recusado',
    status: 400,
    details: { fields },
  });

async function submit(error: unknown) {
  const { user } = renderInRouter(<Example error={error} />);
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  return user;
}

describe('setFormApiError', () => {
  it('põe cada recusa no campo, com o foco no primeiro, e ela some ao corrigir', async () => {
    const user = await submit(refused({ room: ['Sala ocupada.'] }));
    const room = screen.getByLabelText('Sala');

    expect(screen.getByText('Sala ocupada.')).toBeVisible();
    expect(room).toBeInvalid();
    expect(room).toHaveFocus();
    expect(screen.queryByText(/recusados/)).toBeNull();

    await user.type(room, 'B');
    expect(screen.queryByText('Sala ocupada.')).toBeNull();
  });

  it('um campo que a tela não tem vai para cima, sem o nome técnico', async () => {
    await submit(refused({ room: ['Sala ocupada.'], clinicId: ['x'] }));

    expect(screen.getByText('Sala ocupada.')).toBeVisible();
    expect(
      screen.getByText(
        'Alguns dados foram recusados. Confira e tente de novo.',
      ),
    ).toBeVisible();
  });

  it('a recusa sem campo mostra o texto da API', async () => {
    await submit(
      new ApiError({ code: 'CONFLICT', message: 'Horário tomado.' }),
    );
    expect(screen.getByText('Horário tomado.')).toBeVisible();
  });

  it('um defeito nosso mostra o texto comum', async () => {
    await submit(new TypeError('x is undefined'));
    expect(screen.getByText(/Ocorreu um erro inesperado/)).toBeVisible();
  });
});

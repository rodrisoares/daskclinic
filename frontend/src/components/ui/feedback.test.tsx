import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SUCCESS_TIMEOUT, useNotify } from '@/hooks/use-notify';
import { APPOINTMENT_STATUSES } from './appointment-status';
import type { AppointmentStatus } from './appointment-status';
import { Button } from './button';
import { Notice } from './notice';
import { ErrorState } from './screen-state';
import { FormSkeleton, TextSkeleton } from './skeleton';
import { AppointmentTag, StatusTag } from './status-tag';
import { ToastProvider } from './toaster';

function Buttons() {
  const notify = useNotify();
  return (
    <>
      <button onClick={() => notify.success('Dados salvos.')}>salvar</button>
      <button onClick={() => notify.error('Não salvou.')}>falhar</button>
    </>
  );
}

describe('aviso curto', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const press = (name: string) => fireEvent.click(screen.getByText(name));
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const shown = (text: string) =>
    screen
      .getByRole('region', { name: 'Avisos curtos' })
      .textContent.includes(text);

  it('o de sucesso some sozinho', async () => {
    press('salvar');
    await pass(SUCCESS_TIMEOUT - 500);
    expect(shown('Dados salvos.')).toBe(true);
    await pass(1000);
    expect(shown('Dados salvos.')).toBe(false);
  });

  it('o de erro fica até o OK', async () => {
    press('falhar');
    await pass(60_000);
    expect(shown('Não salvou.')).toBe(true);
    press('OK');
    await pass(500);
    expect(shown('Não salvou.')).toBe(false);
  });

  it('o mesmo aviso não empilha', async () => {
    press('falhar');
    press('falhar');
    await pass(100);
    expect(screen.getAllByText('OK')).toHaveLength(1);
  });
});

describe('botão', () => {
  it('trabalhando, mostra o texto e ignora os cliques', async () => {
    const onClick = vi.fn();
    render(
      <Button loading loadingText="Salvando..." onClick={onClick}>
        Salvar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Salvando...' });
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
    expect(button).toHaveFocus();
  });

  it('não envia o formulário sem querer', () => {
    render(<Button>Salvar</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
  });
});

it('cada situação da agenda tem o seu nome', () => {
  const statuses = Object.keys(APPOINTMENT_STATUSES) as AppointmentStatus[];
  render(
    statuses.map((status) => <AppointmentTag key={status} status={status} />),
  );
  for (const { label } of Object.values(APPOINTMENT_STATUSES)) {
    expect(screen.getByText(label)).toBeInTheDocument();
  }
  expect(screen.getByText('Cancelado')).toHaveClass('line-through');
});

it('a etiqueta usa as cores do tom', () => {
  render(<StatusTag tone="danger">Vencida</StatusTag>);
  expect(screen.getByText('Vencida')).toHaveClass('bg-tag-danger-bg');
});

it('só a faixa de erro interrompe o leitor de tela', () => {
  render(
    <>
      <Notice>Dica</Notice>
      <Notice tone="error">Falhou</Notice>
    </>,
  );
  expect(screen.getByRole('note')).toHaveTextContent('Dica');
  expect(screen.getByRole('alert')).toHaveTextContent('Falhou');
});

it('o erro sem nova tentativa não mostra botão', () => {
  render(<ErrorState />);
  expect(screen.queryByRole('button')).toBeNull();
});

it('os blocos cinza dizem "Carregando..."', () => {
  render(
    <>
      <FormSkeleton fields={2} />
      <TextSkeleton />
    </>,
  );
  expect(screen.getAllByRole('status')).toHaveLength(2);
});

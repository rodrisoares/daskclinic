import { act, screen, waitFor, within } from '@testing-library/react';
import { useCallback, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useConfirm } from '@/hooks/use-confirm';
import { renderInRouter } from '@/test/render-in-router';
import { setViewportWidth } from '@/test/viewport';
import { Button } from './button';
import { Modal, ModalCancel } from './modal';
import type { Placement } from './surface-styles';

const closed = vi.fn();
const answered = vi.fn();

interface ScreenProps {
  dirty?: boolean;
  busy?: boolean;
  placement?: Placement;
}

function Screen({ dirty, busy, placement }: ScreenProps) {
  const [open, setOpen] = useState(false);
  const { confirm, confirmation } = useConfirm();
  const close = useCallback(() => {
    closed();
    setOpen(false);
  }, []);
  return (
    <>
      <button onClick={() => setOpen(true)}>abrir</button>
      <Modal
        open={open}
        onClose={close}
        title="Novo paciente"
        subtitle="Clínica Modelo"
        {...{ dirty, busy, placement }}
        footer={
          <>
            <ModalCancel busy={busy} />
            <Button
              onClick={() =>
                void confirm({
                  title: 'Apagar?',
                  description: 'Não tem volta.',
                  confirmLabel: 'Apagar',
                }).then(answered)
              }
            >
              Apagar
            </Button>
          </>
        }
      >
        <input aria-label="Nome" />
      </Modal>
      {confirmation}
    </>
  );
}

async function openModal(props: ScreenProps = {}) {
  closed.mockClear();
  answered.mockClear();
  const view = renderInRouter(<Screen {...props} />);
  await view.user.click(screen.getByRole('button', { name: 'abrir' }));
  return view;
}

const modal = () => screen.queryByRole('dialog', { name: 'Novo paciente' });
const question = () => screen.queryByRole('alertdialog');
const press = (name: string) => screen.getByRole('button', { name });

describe('sem nada preenchido', () => {
  it('o X fecha direto, e o foco volta ao botão que abriu', async () => {
    const { user } = await openModal();
    expect(modal()).toHaveAccessibleDescription('Clínica Modelo');
    await user.click(press('Fechar'));
    expect(modal()).toBeNull();
    expect(press('abrir')).toHaveFocus();
  });

  it('o "Cancelar" fecha direto', async () => {
    const { user } = await openModal();
    await user.click(press('Cancelar'));
    expect(modal()).toBeNull();
    expect(question()).toBeNull();
  });

  it('o Esc fecha direto', async () => {
    const { user } = await openModal();
    await user.keyboard('{Escape}');
    expect(modal()).toBeNull();
    expect(question()).toBeNull();
  });

  it('o Voltar troca de tela e fecha', async () => {
    const { router } = await openModal();
    await act(() => router.navigate(-1));
    expect(await screen.findByText('outra tela')).toBeInTheDocument();
    expect(modal()).toBeNull();
  });
});

describe('com algo preenchido', () => {
  it('pergunta antes, e "Continuar editando" mantém a janela', async () => {
    const { user } = await openModal({ dirty: true });
    await user.type(screen.getByLabelText('Nome'), 'Ana');
    await user.keyboard('{Escape}');
    expect(question()).toHaveAccessibleName('Descartar o que você preencheu?');
    await waitFor(() => expect(press('Continuar editando')).toHaveFocus());
    await user.click(press('Continuar editando'));
    expect(question()).toBeNull();
    expect(screen.getByLabelText('Nome')).toHaveValue('Ana');
    expect(closed).not.toHaveBeenCalled();
  });

  it('o "Cancelar" também pergunta', async () => {
    const { user } = await openModal({ dirty: true });
    await user.click(press('Cancelar'));
    expect(question()).toHaveAccessibleName('Descartar o que você preencheu?');
    expect(closed).not.toHaveBeenCalled();
  });

  it('"Descartar" fecha', async () => {
    const { user } = await openModal({ dirty: true });
    await user.click(press('Fechar'));
    await user.click(press('Descartar'));
    expect(modal()).toBeNull();
    expect(closed).toHaveBeenCalledOnce();
  });

  it('o Voltar também pergunta', async () => {
    const { user, router } = await openModal({ dirty: true });
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/peca');
    await user.click(press('Continuar editando'));
    expect(modal()).toBeInTheDocument();

    await act(() => router.navigate(-1));
    await user.click(press('Descartar'));
    expect(await screen.findByText('outra tela')).toBeInTheDocument();
  });

  it('o X e depois o Voltar mostram uma pergunta só', async () => {
    const { user, router } = await openModal({ dirty: true });
    await user.click(press('Fechar'));
    await act(() => router.navigate(-1));
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    await user.click(press('Continuar editando'));
    expect(question()).toBeNull();
    expect(modal()).toBeInTheDocument();
  });

  it('o F5 é segurado pelo navegador só com a janela aberta', async () => {
    const { user } = await openModal({ dirty: true });
    const reload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(reload()).toBe(true);
    await user.click(press('Fechar'));
    await user.click(press('Descartar'));
    expect(reload()).toBe(false);
  });
});

describe('salvando', () => {
  it('nem o X, nem o "Cancelar", nem o Esc, nem o Voltar fecham, e nada é perguntado', async () => {
    const { user, router } = await openModal({ dirty: true, busy: true });
    await user.click(press('Fechar'));
    await user.click(press('Cancelar'));
    await user.keyboard('{Escape}');
    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe('/peca');
    expect(modal()).toBeInTheDocument();
    expect(question()).toBeNull();
  });

  it('a própria tela pode navegar', async () => {
    const { router } = await openModal({ dirty: true, busy: true });
    await act(() => router.navigate('/'));
    expect(await screen.findByText('outra tela')).toBeInTheDocument();
  });
});

it.each([
  ['a janela do centro não fecha com o clique fora', 1440, 'center', true],
  ['o painel fecha', 1440, 'side', false],
  ['no celular, a folha fecha', 390, 'center', false],
] as const)('%s', async (_name, width, placement, stays) => {
  setViewportWidth(width);
  const { user } = await openModal({ placement });
  const portal = modal()?.closest('[data-base-ui-portal]');
  const backdrop = portal?.querySelector('.bg-overlay');
  if (!backdrop) throw new Error('Sem fundo.');
  await user.click(backdrop);
  expect(modal() !== null).toBe(stays);
});

describe('useConfirm', () => {
  it('devolve a resposta e o foco começa em "Cancelar"', async () => {
    const { user } = await openModal();
    await user.click(press('Apagar'));
    const dialog = within(screen.getByRole('alertdialog', { name: 'Apagar?' }));
    expect(dialog.getByText('Não tem volta.')).toBeInTheDocument();
    await waitFor(() =>
      expect(dialog.getByRole('button', { name: 'Cancelar' })).toHaveFocus(),
    );
    await user.click(dialog.getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(answered).toHaveBeenCalledWith(true));
  });

  it('o X é "não"', async () => {
    const { user } = await openModal();
    await user.click(press('Apagar'));
    const dialog = within(screen.getByRole('alertdialog', { name: 'Apagar?' }));
    await user.click(dialog.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(answered).toHaveBeenCalledWith(false));
    expect(modal()).toBeInTheDocument();
  });

  it('o Esc é "não"', async () => {
    const { user } = await openModal();
    await user.click(press('Apagar'));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(answered).toHaveBeenCalledWith(false));
    expect(modal()).toBeInTheDocument();
  });
});

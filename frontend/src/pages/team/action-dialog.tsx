import { useState } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { ApiError, errorMessage, isSessionOver } from '@/lib/api/api-error';

interface ActionDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Em cima da lista, como a escolha do papel. */
  children?: ReactNode;
  /** O que acontece ao confirmar. */
  effects: string[];
  /** Embaixo da lista, como o bloco das vagas. */
  after?: ReactNode;
  confirmLabel: string;
  /** Quando "Cancelar" confundiria com a própria ação. */
  cancelLabel?: string;
  danger?: boolean;
  disabled?: boolean;
  /** A janela fecha quando ela termina. A recusa aparece dentro. */
  onConfirm: () => Promise<void>;
}

/** A janela que diz o que uma ação muda antes de fazer. */
export function ActionDialog({
  open,
  onClose,
  title,
  children,
  effects,
  after,
  confirmLabel,
  cancelLabel,
  danger,
  disabled,
  onConfirm,
}: ActionDialogProps) {
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');

  const confirm = async () => {
    setWorking(true);
    setFailure('');
    try {
      await onConfirm();
    } catch (error) {
      // O bloco das vagas já mostra que não há vaga, com o que fazer.
      const isSeat = error instanceof ApiError && error.code === 'NO_FREE_SEAT';
      if (!isSeat && !isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width={580}
      busy={working}
      footer={
        <>
          <ModalCancel busy={working}>{cancelLabel}</ModalCancel>
          <Button
            variant={danger ? 'danger' : 'primary'}
            disabled={disabled}
            loading={working}
            onClick={() => void confirm()}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {effects.length > 0 && (
        <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-sm leading-normal">
          {effects.map((effect) => (
            <li key={effect}>{effect}</li>
          ))}
        </ul>
      )}
      {after}
      {failure && <Notice tone="error">{failure}</Notice>}
    </Modal>
  );
}

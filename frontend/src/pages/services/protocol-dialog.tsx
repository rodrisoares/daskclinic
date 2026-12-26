import type { ReactNode } from 'react';
import { StepsEditor } from '@/components/protocol/steps-editor';
import { useStepsEditor } from '@/hooks/use-steps-editor';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import type { ProtocolStep } from '@/lib/services/services-api';

interface ProtocolDialogProps {
  open: boolean;
  onClose: () => void;
  serviceName: string;
  steps: ProtocolStep[];
  /** Já abre com um passo vazio. */
  startAdding: boolean;
  /** Quem recebe o aviso ao salvar. */
  footnote: string;
  /** Recebe os passos prontos. A falha aparece na janela. */
  onSave: (steps: ProtocolStep[]) => Promise<void>;
  /** Nada mudou: a janela só fecha. */
  onSame: () => void;
  /** A pergunta da tela de trás, enquanto a janela não tem a dela. */
  pageGuard: ReactNode;
}

/** Escrever, ordenar e tirar os passos do protocolo da clínica. */
export function ProtocolDialog({
  open,
  onClose,
  serviceName,
  steps: saved,
  startAdding,
  footnote,
  onSave,
  onSame,
  pageGuard,
}: ProtocolDialogProps) {
  const editor = useStepsEditor({ saved, startAdding, onSave, onSame });
  const { dirty, saving, problem } = editor;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar protocolo"
      subtitle={`${serviceName} · protocolo da clínica. Passos numerados, só texto.`}
      width={720}
      dirty={dirty}
      busy={saving}
      footer={
        <>
          <ModalCancel busy={saving} />
          <Button
            loading={saving}
            loadingText="Salvando..."
            onClick={() => void editor.submit()}
          >
            Salvar protocolo
          </Button>
        </>
      }
    >
      <StepsEditor
        editor={editor}
        focusNew={startAdding}
        emptyText='Nenhum passo ainda. Sem passos, o botão "Ver protocolo" não aparece no atendimento.'
      />
      <p className="text-[13px] text-subtle">{footnote}</p>
      {problem && <Notice tone="error">{problem}</Notice>}
      {open && !dirty && !saving && pageGuard}
    </Modal>
  );
}

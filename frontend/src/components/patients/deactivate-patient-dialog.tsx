import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { patientsApi } from '@/lib/patients/patients-api';
import { usePatientActions } from '@/lib/patients/use-patients';

/** O que acontece com o cadastro, antes de desativar. */
export function DeactivatePatientDialog({
  open,
  onClose,
  patient,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  patient: { id: string; name: string };
  onDone: () => void;
}) {
  const { change } = usePatientActions();
  const notify = useNotify();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');

  const confirm = async () => {
    setWorking(true);
    setFailure('');
    try {
      await change(() => patientsApi.deactivate(patient.id));
      onClose();
      onDone();
      notify.success(`${patient.name}: cadastro desativado.`);
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Desativar ${patient.name}?`}
      width={540}
      busy={working}
      footer={
        <>
          <ModalCancel busy={working} />
          <Button
            variant="danger"
            loading={working}
            loadingText="Desativando..."
            onClick={() => void confirm()}
          >
            Desativar
          </Button>
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <p className="text-sm leading-normal">
        O cadastro sai da lista de ativos. O histórico fica guardado, e dá para
        reativar quando quiser.
      </p>
    </Modal>
  );
}

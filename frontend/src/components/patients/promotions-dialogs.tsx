import { useId, useState } from 'react';
import { CHECK } from '@/components/form/control-styles';
import { SelectBox } from '@/components/form/choice-fields';
import { WriteButton } from '@/components/subscription/write-button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import {
  PROMOTIONS_EFFECTS,
  PROMOTIONS_REQUESTS,
  promotionsText,
} from '@/lib/patients/patient-texts';
import { patientsApi } from '@/lib/patients/patients-api';
import type {
  PatientChanges,
  PatientView,
  PromotionsRequest,
} from '@/lib/patients/patients-api';
import { usePatientActions } from '@/lib/patients/use-patients';
import { firstNameOf } from '@/lib/session/person';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  patient: PatientView;
}

/** Grava e fecha a janela. A recusa fica dentro dela. */
function useSave({ patient, onClose }: DialogProps) {
  const { change } = usePatientActions();
  const notify = useNotify();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const save = async (changes: PatientChanges, message: string) => {
    setSaving(true);
    setFailure('');
    try {
      await change(() => patientsApi.save(patient.id, changes));
      onClose();
      notify.success(message);
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  return { saving, failure, save };
}

const REQUESTS = Object.entries(PROMOTIONS_REQUESTS) as [
  PromotionsRequest,
  string,
][];

/** Marca "Não quer receber promoções", com o jeito do pedido. */
export function OptOutDialog(props: DialogProps) {
  const { open, onClose, patient } = props;
  const id = useId();
  const [via, setVia] = useState<PromotionsRequest>('IN_PERSON');
  const { saving, failure, save } = useSave(props);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Não quer receber promoções"
      subtitle={`${patient.name} · marque só se foi um pedido da pessoa`}
      width={520}
      busy={saving}
      footer={
        <>
          <ModalCancel busy={saving} />
          <WriteButton
            loading={saving}
            loadingText="Marcando..."
            onClick={() =>
              void save(
                { noPromotions: true, promotionsVia: via },
                `${patient.name} não recebe mais promoções.`,
              )
            }
          >
            Marcar
          </WriteButton>
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-label">
          Como foi o pedido
        </label>
        <SelectBox
          id={id}
          value={via}
          disabled={saving}
          onChange={(event) => setVia(event.target.value as PromotionsRequest)}
        >
          {REQUESTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectBox>
      </div>
      <ul className="flex list-disc flex-col gap-1 pl-[18px] text-sm leading-normal text-label">
        {PROMOTIONS_EFFECTS.map((text) => (
          <li key={text}>{text}</li>
        ))}
        <li>Fica registrado quem marcou e quando.</li>
      </ul>
    </Modal>
  );
}

/** Desmarca, com a confirmação de que foi um pedido. */
export function OptInDialog(
  props: DialogProps & {
    promotions: NonNullable<PatientView['promotions']>;
    timeZone: string;
  },
) {
  const { open, onClose, patient, promotions, timeZone } = props;
  const [confirmed, setConfirmed] = useState(false);
  const { saving, failure, save } = useSave(props);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Voltar a enviar promoções?"
      subtitle={patient.name}
      width={520}
      busy={saving}
      footer={
        <>
          <ModalCancel busy={saving} />
          <WriteButton
            disabled={!confirmed}
            loading={saving}
            loadingText="Desmarcando..."
            onClick={() =>
              void save(
                { noPromotions: false, confirmedPromotions: true },
                `${patient.name} voltou a receber promoções.`,
              )
            }
          >
            Desmarcar
          </WriteButton>
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <p className="text-sm leading-normal wrap-anywhere text-label">
        {promotionsText(promotions, timeZone)} Desmarque só se foi um pedido
        para voltar a receber.
      </p>
      <label className="flex min-h-11 cursor-pointer items-start gap-2.5 py-2 text-sm leading-normal md:min-h-9">
        <input
          type="checkbox"
          checked={confirmed}
          disabled={saving}
          onChange={(event) => setConfirmed(event.target.checked)}
          className={CHECK}
        />
        <span className="min-w-0 wrap-anywhere">
          {firstNameOf(patient.name)} pediu para voltar a receber promoções.
        </span>
      </label>
      <p className="text-[13px] leading-normal text-subtle">
        Vai para a auditoria, com o seu nome, a data e a hora.
      </p>
    </Modal>
  );
}

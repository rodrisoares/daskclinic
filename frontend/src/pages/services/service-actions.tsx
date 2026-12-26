import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { servicePath } from '@/lib/services/paths';
import { servicesApi } from '@/lib/services/services-api';
import type {
  ServiceListItem,
  ServiceProfessional,
} from '@/lib/services/services-api';
import { useServiceActions } from '@/lib/services/use-services';

export interface ServiceListProps {
  services: ServiceListItem[];
  /** Quem tem agenda agora. */
  professionals: ServiceProfessional[];
  timeZone: string;
  /** O serviço que está sendo reativado agora. */
  reactivating: string | null;
  onDeactivate: (service: ServiceListItem) => void;
  onReactivate: (service: ServiceListItem) => void;
}

/** Os botões de um serviço, nos cartões e na tabela. */
export function ServiceButtons({
  service,
  compact,
  reactivating,
  onDeactivate,
  onReactivate,
}: {
  service: ServiceListItem;
  /** Na tabela, sem caixa. */
  compact?: boolean;
} & Omit<ServiceListProps, 'services' | 'timeZone' | 'professionals'>) {
  const variant = compact ? 'link' : 'secondary';
  const name = <span className="sr-only"> {service.name}</span>;
  if (!service.isActive) {
    return (
      <WriteButton
        variant={compact ? 'link' : 'primary'}
        size="sm"
        className={compact ? undefined : 'rounded-[9px] px-3'}
        loading={reactivating === service.id}
        loadingText="Reativando..."
        onClick={() => onReactivate(service)}
      >
        Reativar
        {name}
      </WriteButton>
    );
  }
  return (
    <>
      <Link
        to={servicePath(service.id)}
        className={buttonStyles({ variant, size: 'sm' })}
      >
        {!compact && <Icon name="pencil" size={16} strokeWidth={2} />}
        Editar
        {name}
      </Link>
      <WriteButton
        variant={variant}
        size="sm"
        className="text-error-text"
        onClick={() => onDeactivate(service)}
      >
        Inativar
        {name}
      </WriteButton>
    </>
  );
}

const Count = ({ value, children }: { value: number; children: string }) => (
  <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5">
    <strong className="font-heading text-[22px] leading-[1.2] font-semibold tabular-nums">
      {value}
    </strong>
    <span className="text-[13px] leading-[1.3] text-label">{children}</span>
  </div>
);

/** O que acontece com o serviço inativado, antes de inativar. */
export function DeactivateServiceDialog({
  open,
  onClose,
  service,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  service: ServiceListItem;
  onDone: () => void;
}) {
  const { saveService } = useServiceActions();
  const notify = useNotify();
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const { futureAppointments, soldPackages } = service.usage;

  const confirm = async () => {
    setWorking(true);
    setFailure('');
    try {
      await saveService(() =>
        servicesApi.save(service.id, { isActive: false }),
      );
      onClose();
      onDone();
      notify.success(
        `${service.name} inativado. ${
          futureAppointments + soldPackages > 0
            ? 'O que já estava marcado ou vendido continua valendo.'
            : 'Nada marcado nem vendido usava o serviço.'
        }`,
      );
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
      title={`Inativar ${service.name}?`}
      width={540}
      busy={working}
      footer={
        <>
          <ModalCancel busy={working} />
          <Button
            variant="danger"
            loading={working}
            loadingText="Inativando..."
            onClick={() => void confirm()}
          >
            Inativar serviço
          </Button>
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <p className="text-sm leading-normal">
        Ele sai dos{' '}
        <strong className="font-semibold">
          novos agendamentos, do link público e dos orçamentos novos
        </strong>
        . Continua no histórico, nas fichas e nos relatórios, e você pode
        reativar quando quiser.
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <Count value={futureAppointments}>
          {futureAppointments === 1
            ? 'agendamento futuro usa este serviço'
            : 'agendamentos futuros usam este serviço'}
        </Count>
        <Count value={soldPackages}>
          {soldPackages === 1
            ? 'pacote vendido ainda tem sessões dele'
            : 'pacotes vendidos ainda têm sessões dele'}
        </Count>
      </div>
      <Notice tone="success">
        <strong className="font-semibold">Tudo isso continua valendo.</strong>{' '}
        Os agendamentos seguem marcados e as pacientes usam as sessões que já
        compraram.
      </Notice>
      {service.showOnline && (
        <Notice tone="warning">
          Este serviço aparece no link público. Depois de inativado, as
          pacientes não conseguem mais marcá-lo online.
        </Notice>
      )}
    </Modal>
  );
}

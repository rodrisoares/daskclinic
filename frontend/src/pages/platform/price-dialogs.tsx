import { useState } from 'react';
import { ConfirmIdentityDialog } from '@/components/two-factor/confirm-identity-dialog';
import { CHECK } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { formatDate, formatMoney } from '@/lib/format/format';
import { monthlyFor, priceEdits, toNewTable } from '@/lib/platform/price-texts';
import type { PriceForm } from '@/lib/platform/price-texts';
import {
  PLATFORM_PRICES_KEY,
  platformPricesApi,
} from '@/lib/platform/prices-api';
import type { PlatformPrices, PriceTableView } from '@/lib/platform/prices-api';
import { useViewAction } from '@/lib/platform/use-platform';
import { EffectList } from './platform-parts';

/** O antes e o depois da tabela nova, e o aviso que não volta atrás. */
export function ReviewPricesDialog({
  open,
  onClose,
  prices,
  before,
  after,
  onSaved,
  onBusyChange,
}: {
  open: boolean;
  onClose: () => void;
  prices: PlatformPrices;
  before: PriceForm;
  after: PriceForm;
  onSaved: () => void;
  /** Salvando, quem segura o Voltar é a janela, e não a tela. */
  onBusyChange: (busy: boolean) => void;
}) {
  const run = useViewAction<PlatformPrices>(PLATFORM_PRICES_KEY);
  const notify = useNotify();
  const [aware, setAware] = useState(false);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const table = toNewTable(after);
  const number = Math.max(...prices.history.map((item) => item.number), 0) + 1;

  const save = async () => {
    setWorking(true);
    onBusyChange(true);
    setFailure('');
    try {
      const next = await run(() => platformPricesApi.schedule(table));
      const created = next.change?.table.number ?? number;
      onClose();
      onSaved();
      notify.success(
        `Tabela ${created} agendada. O aviso foi para as clínicas atuais.`,
      );
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setWorking(false);
      onBusyChange(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Antes de salvar, veja o que muda"
      width={620}
      busy={working}
      footer={
        <>
          <ModalCancel busy={working}>Voltar e revisar</ModalCancel>
          <Button
            disabled={!aware}
            loading={working}
            loadingText="Salvando..."
            onClick={() => void save()}
          >
            Salvar
          </Button>
        </>
      }
    >
      <dl className="flex flex-col">
        {priceEdits(before, after).map(({ label, from, to }) => (
          <div
            key={label}
            className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-overlay-divider py-2 text-sm"
          >
            <dt className="min-w-0 flex-1 basis-44 text-[13px] text-subtle">
              {label}
            </dt>
            <dd className="flex flex-wrap items-center gap-2">
              <span className="text-subtle">{from}</span>
              <Icon name="arrowRight" size={16} className="text-subtle" />
              <span className="sr-only">passa para</span>
              <strong className="font-semibold">{to}</strong>
            </dd>
          </div>
        ))}
      </dl>
      {prices.current && (
        <Notice>
          Exemplo com 3 vagas, no mensal:{' '}
          {formatMoney(monthlyFor(prices.current, 3))} passa a{' '}
          {formatMoney(monthlyFor(table, 3))}.
        </Notice>
      )}
      <EffectList
        title="O que acontece depois"
        effects={[
          'Hoje, as clínicas atuais recebem o aviso por e-mail e no sino, com o preço novo e a data.',
          `A partir de ${formatDate(table.newClinicsFrom)}, as clínicas novas já assinam pela Tabela ${number}.`,
          `A partir de ${formatDate(table.existingClinicsFrom)}, as faturas das clínicas atuais saem com o preço novo.`,
          'Ciclos semestrais e anuais já pagos não mudam: o preço novo vale na renovação.',
        ]}
      />
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-warning-soft-border bg-warning-soft px-3 py-2.5 text-sm leading-[1.45] text-warning-soft-text">
        <input
          type="checkbox"
          checked={aware}
          disabled={working}
          onChange={(event) => setAware(event.target.checked)}
          className={CHECK}
        />
        Entendi que o aviso sai hoje para as clínicas atuais e que, depois de
        enviado, ele não volta atrás.
      </label>
      <p className="text-[13px] leading-[1.45] text-subtle">
        A tabela nova fica no histórico e na auditoria da plataforma, com quem
        fez e quando.
      </p>
      {failure && <Notice tone="error">{failure}</Notice>}
    </Modal>
  );
}

export function CancelPricesDialog({
  open,
  onClose,
  table,
  replaces,
}: {
  open: boolean;
  onClose: () => void;
  table: PriceTableView;
  replaces: PriceTableView;
}) {
  const run = useViewAction<PlatformPrices>(PLATFORM_PRICES_KEY);
  const notify = useNotify();
  return (
    <ConfirmIdentityDialog
      open={open}
      onClose={onClose}
      title={`Cancelar a mudança para a Tabela ${table.number}`}
      description={
        <EffectList
          title="Ao cancelar"
          effects={[
            `A Tabela ${replaces.number} continua valendo para todas as clínicas.`,
            'As clínicas atuais recebem um aviso no sino e por e-mail: o preço não vai mudar.',
            `A Tabela ${table.number} fica no histórico como cancelada e na auditoria.`,
          ]}
        />
      }
      passwordLabel="Sua senha, para confirmar"
      passwordRequired="Digite a sua senha para confirmar."
      cancelLabel="Manter a mudança"
      confirmLabel="Cancelar a mudança"
      danger
      onConfirm={async ({ password }) => {
        await run(() => platformPricesApi.cancel(table.id, password));
        onClose();
        notify.success(
          'Mudança cancelada. As clínicas atuais foram avisadas de que o preço continua o mesmo.',
        );
      }}
    />
  );
}

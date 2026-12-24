import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Modal } from '@/components/ui/modal';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { PLAN_PATH } from '@/lib/navigation/profile-menus';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { planDates } from '@/lib/subscription/plan-dates';
import { lockReason } from '@/lib/subscription/plan-notice';
import {
  isReadOnlySituation,
  ReadOnlyContext,
} from '@/lib/subscription/read-only';
import { BLOCKED_TEXT, READ_ONLY_TEXT } from '@/lib/support/support-texts';
import { useSupport } from '@/lib/support/use-support';
import { useSubscription } from '@/lib/subscription/use-subscription';

const LOCK_REASON = 'Bloqueado: a clínica está em somente leitura.';

const STILL_WORKS = [
  'Ver a agenda, os pacientes, as fichas e os relatórios',
  'Exportar os dados',
  'Chamar as pacientes no WhatsApp, inclusive para os parabéns',
  'Enviar as confirmações dos horários já marcados e registrar a resposta da paciente',
  'Cuidar da segurança da sua conta: senha, 2FA e sessões',
  'Abrir chamados no suporte e receber as respostas',
];

function LockDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const clinic = activeClinicOf(useSession().session);
  const now = useNow();
  const { data } = useSubscription(open);
  const isCanceled = clinic?.situation === 'CANCELED';
  const timeZone = clinic?.timezone ?? 'America/Sao_Paulo';
  const purgeAt = data?.purgeAt;
  const text = isCanceled
    ? `${purgeAt ? `Até ${planDates(timeZone, now).full(purgeAt)}, dá` : 'Dá'} para ver e exportar tudo, mas não para criar nem alterar.`
    : `${data ? `${lockReason(data, timeZone)} ` : ''}Até o pagamento ser confirmado, não dá para criar nem alterar nada. Assim que ele cair, tudo volta na hora.`;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isCanceled
          ? 'A assinatura foi cancelada'
          : 'A clínica está em somente leitura'
      }
      width={520}
      footer={
        <>
          <Button variant="secondary" className="md:mr-auto" onClick={onClose}>
            Fechar
          </Button>
          <SoonLink
            className={buttonStyles({
              variant: 'secondary',
              className: 'text-foreground no-underline',
            })}
          >
            <Icon name="headphones" strokeWidth={2} />
            Abrir um chamado
          </SoonLink>
          {clinic?.role === 'OWNER' && (
            <Link
              to={PLAN_PATH}
              onClick={onClose}
              className={buttonStyles({
                className:
                  'max-md:h-12 max-md:w-full max-md:rounded-xl max-md:text-[15px]',
              })}
            >
              Ver Meu plano
            </Link>
          )}
        </>
      }
    >
      {/* Duas linhas a mais não empurram a lista quando a data chega. */}
      <p className="min-h-[70px] text-[15px] leading-[1.55]">{text}</p>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">O que continua funcionando</h3>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-normal text-label">
          {STILL_WORKS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}

/** Diz às telas de dentro se a clínica está parada, e explica o cadeado. */
export function ReadOnlyProvider({ children }: { children: ReactNode }) {
  const clinic = activeClinicOf(useSession().session);
  const isReadOnly = isReadOnlySituation(clinic?.situation);
  const [open, setOpen] = useState(false);
  // O pagamento caiu com a janela aberta: não há mais o que explicar.
  if (open && !isReadOnly) setOpen(false);
  const notify = useNotify();
  const support = useSupport();
  const isSupport = support !== null;
  const isBlocked = clinic?.situation === 'BLOCKED';
  const isLocked = isSupport && !support.isUnlocked;
  const value = useMemo(() => {
    if (isReadOnly || !isLocked) {
      return {
        ...{ isReadOnly, isSupport, reason: LOCK_REASON },
        explain: () => setOpen(true),
      };
    }
    const reason = isBlocked ? BLOCKED_TEXT : READ_ONLY_TEXT;
    return {
      ...{ isReadOnly: true, isSupport, reason },
      explain: () => notify.info(reason),
    };
  }, [isReadOnly, isLocked, isBlocked, isSupport, notify]);
  return (
    <ReadOnlyContext value={value}>
      {children}
      {isReadOnly && <LockDialog open={open} onClose={() => setOpen(false)} />}
    </ReadOnlyContext>
  );
}

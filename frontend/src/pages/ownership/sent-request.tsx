import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { momentText } from '@/lib/notifications/notification-times';
import { ownershipApi } from '@/lib/ownership/ownership-api';
import type { OwnershipRequest } from '@/lib/ownership/ownership-api';
import { useOwnershipAction } from '@/lib/ownership/use-ownership';
import { firstNameOf, ofClinic } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { StageCard } from './ownership-parts';

const STATES = { done: 'feito', now: 'agora', later: 'depois' };

function Step({
  state,
  title,
  children,
}: {
  state: keyof typeof STATES;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3 py-2">
      <span
        aria-hidden="true"
        className={cn(
          'flex size-6 flex-none items-center justify-center rounded-full',
          state === 'done' && 'bg-success-text text-surface',
          state === 'now' &&
            'border-2 border-warning-strong-text bg-warning-soft',
          state === 'later' && 'border-2 border-input-border',
        )}
      >
        {state === 'done' && <Icon name="check" size={14} strokeWidth={3} />}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-semibold wrap-anywhere">
          {title}
          <span className="sr-only"> ({STATES[state]})</span>
        </span>
        <span className="text-[13px] wrap-anywhere text-label">{children}</span>
      </span>
    </li>
  );
}

/** O pedido enviado, para quem é titular: esperar ou cancelar. */
export function SentRequest({
  request,
  clinicName,
  timeZone,
}: {
  request: OwnershipRequest;
  clinicName: string;
  timeZone: string;
}) {
  const { person } = useSession();
  const now = useNow();
  const run = useOwnershipAction();
  const notify = useNotify();
  const [canceling, setCanceling] = useState(false);
  const first = firstNameOf(request.name);
  const sentAt = momentText(request.createdAt, now, timeZone);

  const cancel = async () => {
    setCanceling(true);
    try {
      await run(() => ownershipApi.cancel(request.id));
      notify.success(
        `Pedido cancelado. Você continua titular, e ${first} recebe o aviso.`,
      );
    } catch (error) {
      notify.apiError(error);
    } finally {
      setCanceling(false);
    }
  };

  return (
    <StageCard
      title={`Aguardando o aceite de ${first}`}
      tag={<StatusTag tone="warning">Pedido aberto</StatusTag>}
      tone="waiting"
    >
      <ol className="flex flex-col">
        <Step state="done" title="Pedido enviado">
          {sentAt.charAt(0).toUpperCase() + sentAt.slice(1)}, por e-mail (
          {request.email}) e no sino.
        </Step>
        <Step state="now" title={`${first} aceita, com a própria senha`}>
          O pedido fica aberto até a pessoa aceitar ou recusar, ou até você
          cancelar.
        </Step>
        <Step state="later" title={`${first} vira titular`}>
          Você recebe o aviso no sino e por e-mail.
        </Step>
      </ol>
      <Notice>
        <strong className="font-semibold">Até o aceite, nada muda.</strong> Você
        continua titular, com o plano e os donos nas suas mãos.
      </Notice>
      <WriteButton
        closedInSupport
        variant="secondary"
        className="self-start text-error-text max-md:h-12 max-md:w-full"
        loading={canceling}
        onClick={() => void cancel()}
      >
        Cancelar o pedido
      </WriteButton>
      <div className="flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3">
        <h3 className="text-[13px] font-semibold">
          O que {first} recebe no sino
        </h3>
        <p className="flex items-start gap-2.5 rounded-lg border border-surface-border bg-surface px-3 py-2.5 text-sm leading-[1.45]">
          <Icon name="bell" className="mt-px text-link" />
          <span className="min-w-0 flex-1 wrap-anywhere">
            {person?.name} quer passar a titularidade {ofClinic(clinicName)}{' '}
            para você. Ao aceitar, você passa a cuidar do plano e dos donos.
          </span>
        </p>
      </div>
    </StageCard>
  );
}

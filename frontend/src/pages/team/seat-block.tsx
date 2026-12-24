import { useEffect, useId, useRef, useState } from 'react';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { errorMessage } from '@/lib/api/api-error';
import { seatsText } from '@/lib/plan/plan-prices';
import { freeSeats, seatPreview } from '@/lib/team/people';
import type { TeamViewer } from '@/lib/team/person-actions';
import { teamApi } from '@/lib/team/team-api';
import type { TeamSeats } from '@/lib/team/team-api';
import { useTeamAction } from '@/lib/team/use-team';

interface SeatBlockProps {
  seats: TeamSeats;
  viewer: TeamViewer;
  /** A frase de quem ocupa, com `{v}` no lugar da vaga: "Ela ocupa {v}." */
  who: string;
}

/**
 * O estado das vagas dentro de uma janela que ocupa uma. Sem vaga livre, quem é
 * titular aumenta ali mesmo; os outros donos veem a quem pedir.
 */
export function SeatBlock({ seats, viewer, who }: SeatBlockProps) {
  const id = useId();
  const run = useTeamAction();
  const createdRef = useRef<HTMLDivElement>(null);
  const [created, setCreated] = useState(false);
  const [working, setWorking] = useState(false);
  const [failure, setFailure] = useState('');
  const { total, used } = seats;
  const free = freeSeats(seats);
  const inUse = `${used} de ${total} em uso.`;

  // O botão clicado some: o foco segue para o que aconteceu.
  useEffect(() => {
    if (created) createdRef.current?.focus();
  }, [created]);

  if (free > 0) {
    const seat = created
      ? 'a vaga nova'
      : free === 1
        ? 'a vaga livre'
        : 'uma das vagas livres';
    return (
      <div ref={createdRef} tabIndex={-1} className="outline-none">
        <Notice>
          <strong className="font-semibold">
            {created
              ? `Vaga criada: agora são ${seatsText(total)}.`
              : `Vaga livre: ${inUse}`}
          </strong>{' '}
          {created && 'A mudança foi para a auditoria. '}
          {who.replace('{v}', seat)}
          {!created && ' A fatura não muda.'}
        </Notice>
      </div>
    );
  }

  if (!viewer.isHolder) {
    return (
      <Notice tone="warning">
        <strong className="font-semibold">Sem vaga livre.</strong>{' '}
        {viewer.holderName
          ? `Só quem é titular, ${viewer.holderName}, aumenta as vagas. Peça a essa pessoa.`
          : 'Só quem é titular aumenta as vagas.'}
      </Notice>
    );
  }

  const increase = async () => {
    setWorking(true);
    setFailure('');
    try {
      await run(() => teamApi.increaseSeats(total + 1));
      setCreated(true);
    } catch (error) {
      setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };

  return (
    <div
      role="group"
      aria-labelledby={id}
      className="flex flex-col gap-2 rounded-lg border border-warning-soft-border bg-warning-strong px-3.5 py-3 text-[13px] leading-[1.45] text-label"
    >
      <p
        id={id}
        className="flex items-start gap-2.5 font-semibold text-warning-soft-text"
      >
        <Icon name="alert" size={16} strokeWidth={2} className="mt-px" />
        Sem vaga livre: {inUse}
      </p>
      <p className="pl-[26px]">{seatPreview(seats)}</p>
      <div className="flex flex-col items-start gap-2 pt-0.5 pl-[26px]">
        <WriteButton
          closedInSupport
          icon="plus"
          size="md"
          loading={working}
          loadingText="Aumentando..."
          onClick={() => void increase()}
        >
          Aumentar para {seatsText(total + 1)}
        </WriteButton>
        {failure && (
          <p role="alert" className="text-error-text">
            {failure}
          </p>
        )}
      </div>
    </div>
  );
}

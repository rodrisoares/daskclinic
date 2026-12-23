import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { formatMoney } from '@/lib/format/format';
import { MAX_SEATS, seatsText } from '@/lib/plan/plan-prices';
import {
  checkSeats,
  monthlyWith,
  seatsChangedText,
} from '@/lib/subscription/seat-change';
import { subscriptionApi } from '@/lib/subscription/subscription-api';
import type {
  SeatHolder,
  SubscriptionView,
} from '@/lib/subscription/subscription-api';
import { useSubscriptionAction } from '@/lib/subscription/use-subscription';
import { ROLE_NAMES, shortDay } from '@/lib/team/people';
import { cn } from '@/lib/utils';

/** O que acontece com quem perde a vaga. */
const effectOf = ({ kind, role }: SeatHolder) =>
  kind === 'invite'
    ? 'cancela o convite'
    : role === 'OWNER'
      ? 'deixa de atender'
      : 'conta desativada';

function detailOf(
  { kind, role, isMe, expiresAt }: SeatHolder,
  timeZone: string,
): string {
  if (kind === 'invite') {
    return `Convite pendente${expiresAt ? `, vale até ${shortDay(expiresAt, timeZone)}` : ''}`;
  }
  const what = role === 'OWNER' ? 'Dono(a) que atende' : ROLE_NAMES[role];
  return isMe ? `${what} · você` : what;
}

const TRIAL_RULES = [
  'No teste, as vagas mudam sem custo.',
  'A quantidade não fica abaixo das vagas em uso.',
  'A mudança fica na auditoria.',
];
const PAID_RULES = [
  'Aumentar: cada vaga nova é cobrada pelo mês inteiro, mesmo criada no meio do ciclo.',
  'Diminuir: a quantidade cai na hora, e o valor, a partir do ciclo seguinte, sem devolução. A quantidade não fica abaixo das vagas em uso.',
  'A mudança fica na auditoria.',
];
const READ_ONLY_RULES = [
  'Em somente leitura, só dá para diminuir. A clínica continua em somente leitura até o pagamento.',
  'A mudança fica na auditoria.',
];

function rulesOf({ situation, readOnlyBecause }: SubscriptionView): string[] {
  if (situation === 'TRIAL') return TRIAL_RULES;
  if (situation !== 'READ_ONLY') return PAID_RULES;
  // Quem só fez o teste ainda não tem ciclo.
  return readOnlyBecause === 'TRIAL'
    ? READ_ONLY_RULES
    : [
        'A redução vale a partir do ciclo seguinte, sem devolução.',
        ...READ_ONLY_RULES,
      ];
}

interface SeatsDialogProps {
  open: boolean;
  onClose: () => void;
  view: SubscriptionView;
  timeZone: string;
}

/**
 * Mudar a quantidade de vagas, com a prévia do valor. Em somente leitura, só
 * diminui, e pergunta quem perde a agenda.
 */
export function SeatsDialog({
  open,
  onClose,
  view,
  timeZone,
}: SeatsDialogProps) {
  const id = useId();
  const run = useSubscriptionAction();
  const notify = useNotify();
  const { seats: current, seatHolders, situation } = view;
  const isReadOnly = situation === 'READ_ONLY';
  const [text, setText] = useState(() =>
    String(isReadOnly ? Math.max(1, current - 1) : current),
  );
  const [touched, setTouched] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [failure, setFailure] = useState('');
  const [working, setWorking] = useState(false);
  const { seats, problem, leadsToTeam, mustRelease } = checkSeats(text, view);
  const isSame = !problem && seats === current;
  const chosen = seatHolders
    .filter((holder) => picked.includes(holder.id))
    .slice(0, mustRelease);
  const used = seatHolders.length;

  const change = (next: string) => {
    setText(next);
    setTouched(true);
    setFailure('');
  };
  const step = (by: number) =>
    change(String((Number.isNaN(seats) ? current : seats) + by));
  const lessBlocked = !Number.isNaN(seats) && seats <= 1;
  const moreBlocked =
    !Number.isNaN(seats) && seats >= (isReadOnly ? current : MAX_SEATS);

  const confirm = async () => {
    if (problem || isSame) return;
    const missing = mustRelease - chosen.length;
    if (missing > 0) {
      setFailure(
        `Escolha quem perde a agenda: ${missing === 1 ? 'falta 1' : `faltam ${missing}`}.`,
      );
      return;
    }
    setWorking(true);
    setFailure('');
    try {
      await run(() =>
        subscriptionApi.changeSeats({
          seats,
          currentSeats: current,
          release: chosen.map(({ kind, id }) => ({ kind, id })),
        }),
      );
      notify.success(seatsChangedText(view, seats, chosen));
      onClose();
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setWorking(false);
    }
  };

  const stepper = (
    icon: 'minus' | 'plus',
    label: string,
    by: number,
    blocked: boolean,
  ) => (
    <button
      type="button"
      aria-label={label}
      aria-disabled={blocked || undefined}
      onClick={() => !blocked && step(by)}
      className="flex size-12 flex-none items-center justify-center rounded-lg border border-button-secondary-border bg-button-secondary aria-disabled:cursor-not-allowed aria-disabled:opacity-(--button-disabled-opacity) md:size-10"
    >
      <Icon name={icon} strokeWidth={2} />
    </button>
  );
  const before = monthlyWith(view, current);
  const contracted = `${seatsText(current)}${isReadOnly ? '' : current === 1 ? ' contratada' : ' contratadas'}`;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isReadOnly ? 'Diminuir vagas' : 'Mudar a quantidade de vagas'}
      width={620}
      dirty={touched && !isSame}
      busy={working}
      footer={
        <>
          <ModalCancel busy={working} />
          <Button
            disabled={problem !== '' || isSame}
            loading={working}
            onClick={() => void confirm()}
          >
            {problem || isSame
              ? 'Confirmar'
              : `${isReadOnly ? 'Diminuir para' : 'Confirmar'} ${seatsText(seats)}`}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-normal">
        {isReadOnly
          ? `A clínica está em somente leitura, e Usuários está travado. Por isso, você escolhe aqui quem perde a agenda ou qual convite é cancelado. Hoje: ${contracted}, ${used} em uso.`
          : `Hoje: ${contracted} e ${used} em uso.${situation === 'TRIAL' ? ' No teste grátis, dá para mudar sem custo.' : ''}`}
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-seats`} className="text-sm font-medium">
          {isReadOnly ? 'Ficar com quantas vagas' : 'Vagas contratadas'}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {stepper('minus', 'Uma vaga a menos', -1, lessBlocked)}
          <input
            id={`${id}-seats`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={text}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${id}-problem` : undefined}
            onChange={({ target }) =>
              change(
                target.value
                  .replace(/\D/g, '')
                  .replace(/^0+(?=\d)/, '')
                  .slice(0, String(MAX_SEATS).length),
              )
            }
            className={cn(
              'h-12 w-[72px] rounded-lg border bg-surface-input px-2.5 text-center text-base font-semibold md:h-10',
              problem ? 'border-input-border-error' : 'border-input-border',
            )}
          />
          {stepper('plus', 'Uma vaga a mais', 1, moreBlocked)}
          <span className="text-sm text-label">{used} em uso hoje</span>
        </div>
      </div>
      {problem && (
        <div id={`${id}-problem`}>
          <Notice tone="error">
            {problem}
            {leadsToTeam && (
              <Link
                to="/app/administracao/usuarios"
                className="mt-1.5 block font-semibold underline hover:no-underline"
              >
                Ir para Usuários
              </Link>
            )}
          </Notice>
        </div>
      )}
      {mustRelease > 0 && (
        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">
            Quem perde a agenda: escolha {mustRelease}
          </legend>
          {seatHolders.map((holder) => {
            const on = chosen.includes(holder);
            return (
              <label
                key={holder.id}
                className={cn(
                  'flex items-center gap-2.5 rounded-lg border px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring',
                  on
                    ? 'border-brand bg-info-soft'
                    : 'border-button-secondary-border bg-button-secondary',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={!on && chosen.length >= mustRelease}
                  onChange={() => {
                    setTouched(true);
                    setFailure('');
                    setPicked(
                      chosen
                        .map(({ id }) => id)
                        .filter((id) => id !== holder.id)
                        .concat(on ? [] : [holder.id]),
                    );
                  }}
                  className="size-[18px] flex-none accent-brand outline-none"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-px">
                  <span className="text-sm font-medium wrap-anywhere">
                    {holder.name}
                  </span>
                  <span className="text-xs text-subtle">
                    {detailOf(holder, timeZone)}
                  </span>
                </span>
                <StatusTag tone={on ? 'danger' : 'neutral'}>
                  {effectOf(holder)}
                </StatusTag>
              </label>
            );
          })}
          <p role="status" className="text-xs text-subtle">
            {chosen.length} de {mustRelease}{' '}
            {mustRelease === 1 ? 'escolhida' : 'escolhidas'}
          </p>
        </fieldset>
      )}
      {!problem && (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Prévia do custo</h3>
          <p
            role="status"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-info-soft-border bg-info-soft px-3.5 py-2.5 text-sm"
          >
            <span className="min-w-0 flex-1 font-medium">Por mês</span>
            {!isSame && (
              <>
                <s className="text-subtle">{formatMoney(before)}</s>
                <Icon
                  name="arrowRight"
                  size={16}
                  className="text-placeholder"
                />
              </>
            )}
            <span className="font-semibold text-info-text">
              {formatMoney(monthlyWith(view, seats))}
            </span>
          </p>
        </div>
      )}
      {isReadOnly && (
        <Notice tone="warning">
          Os agendamentos futuros de quem perde a agenda ficam destacados para a
          recepção remarcar.
        </Notice>
      )}
      <ul className="flex list-disc flex-col gap-1 pl-[18px] text-[13px] leading-[1.45] text-label">
        {rulesOf(view).map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      {failure && <Notice tone="error">{failure}</Notice>}
    </Modal>
  );
}

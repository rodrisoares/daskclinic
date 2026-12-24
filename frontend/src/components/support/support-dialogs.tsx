import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { ConfirmIdentityDialog } from '@/components/two-factor/confirm-identity-dialog';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { personRole } from '@/lib/platform/clinic-people';
import { usePerson } from '@/lib/session/session';
import { SUPPORT_PEOPLE_KEY, supportApi } from '@/lib/support/support-api';
import type { SupportPerson } from '@/lib/support/support-api';
import {
  lastedText,
  receivers,
  wholeMinutes,
  withPeriod,
} from '@/lib/support/support-texts';
import type { SupportState } from '@/lib/support/use-support';
import { ChoiceCard, EffectBox } from './support-parts';

interface DialogProps {
  open: boolean;
  onClose: () => void;
}

const useSupportPeople = (enabled: boolean) =>
  useQuery({
    queryKey: SUPPORT_PEOPLE_KEY,
    queryFn: ({ signal }) => supportApi.people(signal),
    enabled,
    staleTime: 0,
  });

/** Pede a senha de quem está no suporte e libera as alterações. */
export function UnlockDialog({
  onUnlock,
  ...dialog
}: DialogProps & { onUnlock: (password: string) => Promise<void> }) {
  const { name } = usePerson();
  return (
    <ConfirmIdentityDialog
      {...dialog}
      width={560}
      title="Liberar alterações por 5 minutos"
      description={
        <div className="flex flex-col gap-3.5">
          <p>
            Você vai poder criar e alterar como {name}. Cada ação fica na
            auditoria da clínica como "Suporte DaskClinic, vendo como {name}".
          </p>
          <EffectBox
            title="Enquanto estiver liberado"
            effects={[
              'Vale 5 minutos; depois, volta sozinho para só leitura.',
              'Senha, 2FA, exportação e anonimização continuam fechadas.',
              'Ficha, fotos e termos continuam ocultos.',
            ]}
          />
        </div>
      }
      passwordLabel="Sua senha, para confirmar"
      passwordRequired="Digite a sua senha para liberar."
      cancelLabel="Continuar só leitura"
      confirmLabel="Liberar por 5 minutos"
      onConfirm={({ password }) => onUnlock(password)}
    />
  );
}

function PeopleOptions({
  people,
  target,
  onPick,
}: {
  people: SupportPerson[];
  target: string;
  onPick: (id: string) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-label">Ver como</legend>
      <div className="grid gap-2 md:grid-cols-2">
        {people.map((person) => (
          <ChoiceCard
            key={person.id}
            name={name}
            checked={person.id === target}
            onChange={() => onPick(person.id)}
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-sm leading-[1.35] font-medium wrap-anywhere">
                {person.name}
              </span>
              <span className="text-xs leading-[1.4] text-subtle">
                {personRole(person)}
                {person.isViewed && ' · vendo agora'}
              </span>
            </span>
          </ChoiceCard>
        ))}
      </div>
    </fieldset>
  );
}

export function SwitchDialog({
  open,
  onClose,
  onSwitch,
}: DialogProps & { onSwitch: (person: SupportPerson) => Promise<void> }) {
  const query = useSupportPeople(open);
  const [picked, setPicked] = useState('');
  const [busy, setBusy] = useState(false);
  const people = query.data;
  const target =
    people?.find(({ id }) => id === picked) ??
    people?.find(({ isViewed }) => isViewed);
  const change = async () => {
    if (!target || busy) return;
    setBusy(true);
    try {
      await onSwitch(target);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      {...{ open, onClose, busy }}
      width={600}
      title="Trocar o usuário visto"
      footer={
        <>
          <ModalCancel busy={busy} />
          <Button
            disabled={!target}
            loading={busy}
            onClick={() => void change()}
            className="max-md:whitespace-normal"
          >
            {target?.isViewed ? 'Continuar como' : 'Ver como'}{' '}
            {target?.name ?? '...'}
          </Button>
        </>
      }
    >
      {people ? (
        <PeopleOptions
          people={people}
          target={target?.id ?? ''}
          onPick={setPicked}
        />
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <div className="grid gap-2 pt-7 md:grid-cols-2">
          <LoadingLabel />
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-[59px] rounded-lg" />
          ))}
        </div>
      )}
      <p className="text-[13px] leading-[1.45] text-subtle">
        O tempo continua contando e o acesso volta para só leitura. Os donos e a
        pessoa nova recebem o aviso no sino.
      </p>
    </Modal>
  );
}

export function EndDialog({
  open,
  onClose,
  support: { view, usedSeconds },
  onEnd,
}: DialogProps & { support: SupportState; onEnd: () => Promise<void> }) {
  const viewed = usePerson();
  const { data } = useSupportPeople(open);
  const [busy, setBusy] = useState(false);
  const owners = (data ?? []).filter(({ role }) => role === 'OWNER');
  const isOwner = viewed.profile === 'owner';
  const who = data
    ? receivers(
        owners.map(({ name }) => name),
        { name: viewed.name, isOwner },
      )
    : `Os donos${isOwner ? '' : ` e ${viewed.name}`} recebem`;
  const end = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onEnd();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      {...{ open, onClose, busy }}
      width={540}
      title="Encerrar o acesso de suporte?"
      footer={
        <>
          <ModalCancel busy={busy}>Continuar no acesso</ModalCancel>
          <Button loading={busy} onClick={() => void end()}>
            Encerrar e voltar à clínica
          </Button>
        </>
      }
    >
      <EffectBox
        title="Ao encerrar"
        effects={[
          `${who} o aviso no sino de que o acesso terminou.`,
          `O acesso fica registrado na auditoria da clínica e na da plataforma: ${lastedText(wholeMinutes(usedSeconds))}, ${view.wasUnlocked ? 'com alterações liberadas' : 'só leitura'}, ${withPeriod(view.reason)}`,
        ]}
      />
    </Modal>
  );
}

/** O tempo acabou: só dá para renovar ou encerrar. */
export function TimeUpDialog({
  open,
  onRenew,
  onEnd,
}: {
  open: boolean;
  onRenew: () => Promise<void>;
  onEnd: () => Promise<void>;
}) {
  const { name } = usePerson();
  const [busy, setBusy] = useState<'confirm' | 'cancel' | null>(null);
  const run = async (which: 'confirm' | 'cancel', act: () => Promise<void>) => {
    if (busy) return;
    setBusy(which);
    try {
      await act();
    } finally {
      setBusy(null);
    }
  };
  return (
    <ConfirmDialog
      {...{ open, busy }}
      mustChoose
      icon="clock"
      title="O tempo do acesso acabou"
      description={
        <div className="flex flex-col gap-3.5">
          <p>
            Os 15 minutos vendo como {name} terminaram. A tela ficou parada para
            nada ser alterado sem querer.
          </p>
          <EffectBox
            title="Se renovar"
            effects={[
              'Mais 15 minutos, começando de novo só para leitura.',
              'Os donos não recebem outro aviso: o acesso é o mesmo.',
            ]}
          />
        </div>
      }
      cancelLabel="Encerrar e voltar à clínica"
      confirmLabel="Renovar por 15 minutos"
      onCancel={() => void run('cancel', onEnd)}
      onConfirm={() => void run('confirm', onRenew)}
    />
  );
}

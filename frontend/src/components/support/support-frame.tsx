import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useNotify } from '@/hooks/use-notify';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { clinicPath } from '@/lib/platform/paths';
import { toPerson } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { SUPPORT_PEOPLE_KEY, supportApi } from '@/lib/support/support-api';
import type { SupportPerson } from '@/lib/support/support-api';
import { SupportControlsContext } from '@/lib/support/support-controls';
import { useSupport, useSupportDeadlines } from '@/lib/support/use-support';
import type { SupportState } from '@/lib/support/use-support';
import { SupportBar } from './support-bar';
import {
  EndDialog,
  SwitchDialog,
  TimeUpDialog,
  UnlockDialog,
} from './support-dialogs';

type DialogId = 'unlock' | 'switch' | 'end';

function Support({
  support,
  dialog: { id, round },
  show,
  close,
}: {
  support: SupportState;
  dialog: { id: DialogId | null; round: number };
  show: (id: DialogId) => void;
  close: () => void;
}) {
  const { signedIn, refreshed, reload } = useSession();
  const client = useQueryClient();
  const navigate = useNavigate();
  const notify = useNotify();
  const [locking, setLocking] = useState(false);
  const { clinicId } = support.view;
  const { isTimeUp } = support;
  const open = (which: DialogId) => id === which && !isTimeUp;

  /** Uma recusa pode querer dizer que outra aba mudou o acesso. */
  const failed = (error: unknown) => {
    notify.apiError(error);
    void reload();
    void client.invalidateQueries({ queryKey: SUPPORT_PEOPLE_KEY });
  };
  const end = async () => {
    try {
      signedIn(await supportApi.end(), clinicPath(clinicId));
    } catch (error) {
      failed(error);
    }
  };
  const renew = async () => {
    try {
      refreshed(await supportApi.renew());
      close();
      void client.invalidateQueries();
      notify.success('Acesso renovado por 15 minutos.');
    } catch (error) {
      failed(error);
    }
  };
  const lock = async () => {
    setLocking(true);
    try {
      refreshed(await supportApi.lock());
      notify.success('De volta ao só leitura.');
    } catch (error) {
      failed(error);
    } finally {
      setLocking(false);
    }
  };
  const switchTo = async (person: SupportPerson) => {
    if (person.isViewed) {
      close();
      notify.info('Nada mudou.');
      return;
    }
    try {
      const next = await supportApi.switchTo(person.id);
      // A tela de agora pode não existir para a pessoa nova.
      void navigate(PROFILE_MENUS[toPerson(next).profile].home, {
        replace: true,
      });
      signedIn(next);
      notify.success(`Agora você vê como ${person.name}.`);
    } catch (error) {
      failed(error);
    }
  };

  return (
    <>
      <SupportBar
        {...{ support, locking }}
        onUnlock={() => show('unlock')}
        onLock={() => void lock()}
        onSwitch={() => show('switch')}
        onEnd={() => show('end')}
      />
      <UnlockDialog
        key={`unlock-${round}`}
        open={open('unlock')}
        onClose={close}
        onUnlock={async (password) => {
          refreshed(await supportApi.unlock(password));
          close();
          notify.success('Alterações liberadas por 5 minutos.');
        }}
      />
      <SwitchDialog
        key={`switch-${round}`}
        open={open('switch')}
        onClose={close}
        onSwitch={switchTo}
      />
      <EndDialog
        open={open('end')}
        onClose={close}
        support={support}
        onEnd={end}
      />
      <TimeUpDialog open={isTimeUp} onRenew={renew} onEnd={end} />
    </>
  );
}

/** A moldura, com a faixa do acesso de suporte por cima quando há um. */
export function SupportFrame({ children }: { children: ReactNode }) {
  const support = useSupport();
  useSupportDeadlines();
  const [dialog, setDialog] = useState<{ id: DialogId | null; round: number }>({
    id: null,
    round: 0,
  });
  const show = (id: DialogId) =>
    setDialog(({ round }) => ({ id, round: round + 1 }));
  const isSupport = support !== null;
  const controls = useMemo(
    () => (isSupport ? { askToEnd: () => show('end') } : null),
    [isSupport],
  );
  return (
    <SupportControlsContext value={controls}>
      <div className="flex min-h-svh flex-col">
        {support && (
          <Support
            {...{ support, dialog, show }}
            close={() => setDialog((before) => ({ ...before, id: null }))}
          />
        )}
        {children}
      </div>
    </SupportControlsContext>
  );
}

import { useState } from 'react';
import { OpenButton } from '@/components/subscription/write-button';
import { ImagePicker } from '@/components/ui/image-picker';
import { UserAvatar } from '@/components/user-avatar';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import { accountApi } from '@/lib/account/account-api';
import { ImageProblem, preparePhoto } from '@/lib/images/image-file';
import { usePerson, useSession } from '@/lib/session/session';
import type { SessionView } from '@/lib/session/session-api';

/** A foto da conta. Vale na hora, sem o botão de salvar. */
export function AccountPhoto() {
  const { initials, color, photo } = usePerson();
  const { refreshed } = useSession();
  const notify = useNotify();
  const { confirm, confirmation } = useConfirm();
  const [busy, setBusy] = useState<'send' | 'remove' | null>(null);

  const run = async (
    what: 'send' | 'remove',
    action: () => Promise<SessionView>,
    done: string,
  ) => {
    setBusy(what);
    try {
      refreshed(await action());
      notify.success(done);
    } catch (error) {
      if (error instanceof ImageProblem) notify.error(error.message);
      else notify.apiError(error);
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    const sure = await confirm({
      title: 'Remover a sua foto?',
      description: 'No lugar dela, voltam a aparecer as suas iniciais.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!sure) return;
    await run('remove', accountApi.removePhoto, 'Foto removida.');
    // O botão clicado sumiu com a foto.
    document.getElementById('photo-upload')?.focus({ preventScroll: true });
  };

  return (
    <div className="flex items-center gap-4">
      <UserAvatar
        initials={initials}
        color={color}
        photo={photo}
        className="size-[72px] font-heading text-2xl"
      />
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <ImagePicker
            id="photo-upload"
            button={OpenButton}
            variant="secondary"
            size="md"
            icon={busy === 'send' ? undefined : 'camera'}
            loading={busy === 'send'}
            loadingText="Enviando..."
            disabled={busy === 'remove'}
            className="max-md:h-11"
            onPick={(file) =>
              void run(
                'send',
                async () => accountApi.sendPhoto(await preparePhoto(file)),
                'Foto salva.',
              )
            }
          >
            Trocar foto
          </ImagePicker>
          {photo && (
            <OpenButton
              variant="secondary"
              size="md"
              loading={busy === 'remove'}
              loadingText="Removendo..."
              disabled={busy === 'send'}
              className="text-error-text max-md:h-11"
              onClick={() => void remove()}
            >
              Remover
            </OpenButton>
          )}
        </div>
        <p className="text-xs text-subtle">
          JPG ou PNG de até 5 MB. A foto é reduzida antes do envio.
        </p>
      </div>
      {confirmation}
    </div>
  );
}

import { useState } from 'react';
import type { ReactNode } from 'react';
import { WriteButton } from '@/components/subscription/write-button';
import { ImagePicker } from '@/components/ui/image-picker';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import { ImageProblem, preparePhoto } from '@/lib/images/image-file';
import type { Professional } from '@/lib/professionals/professionals-api';
import { cn } from '@/lib/utils';
import { ProfessionalAvatar } from './professional-avatar';

/** A foto do perfil profissional. Vale na hora, sem o botão de salvar. */
export function ProfessionalPhotoControl({
  professional,
  hint,
  large,
  onSend,
  onRemove,
}: {
  professional: Professional;
  hint: ReactNode;
  /** Como no Meu perfil, com os botões em cima da dica. */
  large?: boolean;
  onSend: (image: Blob) => Promise<unknown>;
  onRemove: () => Promise<unknown>;
}) {
  const notify = useNotify();
  const { confirm, confirmation } = useConfirm();
  const [busy, setBusy] = useState<'send' | 'remove' | null>(null);
  const { photo } = professional;

  const run = async (
    what: 'send' | 'remove',
    action: () => Promise<unknown>,
    done: string,
  ) => {
    setBusy(what);
    try {
      await action();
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
      title: 'Remover a foto do perfil?',
      description: 'A agenda e o link voltam a mostrar as iniciais.',
      confirmLabel: 'Remover',
      danger: true,
    });
    if (!sure) return;
    await run('remove', onRemove, 'Foto removida.');
    // O botão clicado sumiu com a foto.
    document
      .getElementById('professional-photo')
      ?.focus({ preventScroll: true });
  };

  return (
    <div
      className={cn(
        'flex items-center',
        large ? 'gap-4' : 'flex-wrap gap-x-3 gap-y-2.5',
      )}
    >
      <ProfessionalAvatar
        professional={professional}
        className={cn(
          'font-heading',
          large ? 'size-[72px] text-2xl' : 'size-[52px] text-[17px]',
        )}
      />
      <div
        className={cn(
          'flex min-w-0 flex-1',
          large
            ? 'flex-col gap-1.5'
            : 'flex-wrap items-center gap-x-3 gap-y-2.5',
        )}
      >
        <p
          className={cn(
            'text-subtle',
            large
              ? 'order-last text-xs leading-[1.45]'
              : 'min-w-0 flex-1 basis-44 text-[13px] leading-[1.45]',
          )}
        >
          {hint}
        </p>
        <div className="flex flex-wrap gap-2">
          <ImagePicker
            id="professional-photo"
            variant="secondary"
            size={large ? 'md' : 'sm'}
            icon={busy === 'send' ? undefined : 'camera'}
            loading={busy === 'send'}
            loadingText="Enviando..."
            disabled={busy === 'remove'}
            className="max-md:h-11"
            onPick={(file) =>
              void run(
                'send',
                async () => onSend(await preparePhoto(file)),
                'Foto salva.',
              )
            }
          >
            {photo ? 'Trocar foto' : 'Enviar foto'}
          </ImagePicker>
          {photo && (
            <WriteButton
              variant="secondary"
              size={large ? 'md' : 'sm'}
              loading={busy === 'remove'}
              loadingText="Removendo..."
              disabled={busy === 'send'}
              className="text-error-text max-md:h-11"
              onClick={() => void remove()}
            >
              Remover
            </WriteButton>
          )}
        </div>
      </div>
      {confirmation}
    </div>
  );
}

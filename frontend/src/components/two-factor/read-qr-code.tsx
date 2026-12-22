import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import { copyText } from '@/lib/copy-text';
import type { TwoFactorSetup } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';

interface ReadQrCodeProps extends TwoFactorSetup {
  onNext: () => void;
  /** No Meu perfil, dá para desistir, e o QR code fica ao lado do texto. */
  onCancel?: () => void;
}

/** Etapa 1: o QR code e a chave para digitar. */
export function ReadQrCode({
  secret,
  qrCodeDataUrl,
  onNext,
  onCancel,
}: ReadQrCodeProps) {
  const notify = useNotify();
  const beside = onCancel !== undefined;
  const copy = () =>
    void copyText(secret.replaceAll(' ', '')).then((copied) =>
      copied
        ? notify.success('Chave copiada.')
        : notify.error('Não foi possível copiar. Selecione a chave e copie.'),
    );

  return (
    <div className={cn('flex flex-col gap-3.5', !beside && 'items-center')}>
      <div
        className={cn(
          'flex flex-col items-center gap-3.5',
          beside && 'md:flex-row md:items-start md:gap-5',
        )}
      >
        <img
          src={qrCodeDataUrl}
          alt="QR code para ler no aplicativo"
          width={184}
          height={184}
          className="flex-none rounded-xl border border-surface-border bg-white p-2"
        />
        <div
          className={cn(
            'flex min-w-0 flex-col items-center gap-3.5',
            beside && 'md:items-start',
          )}
        >
          {beside && (
            <h3 className="text-[15px] font-semibold">
              Leia o QR code com o aplicativo
            </h3>
          )}
          <p
            className={cn(
              'text-center text-sm leading-normal text-nav-text',
              beside && 'md:text-left',
            )}
          >
            Use o Google Authenticator, o Microsoft Authenticator, o 1Password
            ou outro aplicativo de códigos.
          </p>
          <div
            className={cn(
              'flex flex-col items-center gap-2',
              beside && 'md:items-start',
            )}
          >
            <span className="text-[13px] text-subtle">
              Não consegue ler? Digite esta chave no aplicativo:
            </span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <code className="rounded-md bg-tag-neutral-bg px-3 py-2 text-center text-[15px] font-semibold tracking-[.08em] text-foreground">
                {secret}
              </code>
              <Button
                variant="secondary"
                size="md"
                className="px-3"
                onClick={copy}
              >
                <Icon name="copy" size={16} />
                Copiar a chave
              </Button>
            </div>
          </div>
        </div>
      </div>
      <div className={beside ? 'flex flex-wrap gap-2.5' : 'w-full'}>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button size={beside ? 'lg' : 'xl'} onClick={onNext}>
          Já li o QR code
          <Icon name="arrowRight" size={beside ? 16 : 18} strokeWidth={2} />
        </Button>
      </div>
    </div>
  );
}

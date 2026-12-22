import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { CrashState } from '@/components/ui/screen-state';
import { useCrashReport } from './use-crash-report';

/**
 * A página inteira, quando a moldura quebra ou a tela não tem moldura. Os dois
 * botões recarregam o sistema, porque nada dele está garantido aqui.
 */
export function PageCrash({ error }: { error: unknown }) {
  const crash = useCrashReport(error, 'page');
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl border border-surface-border bg-surface">
        <CrashState {...crash}>
          <Button onClick={() => window.location.reload()}>
            Tentar de novo
          </Button>
          <a href="/" className={buttonStyles({ variant: 'secondary' })}>
            Ir para o início
          </a>
        </CrashState>
      </div>
    </main>
  );
}

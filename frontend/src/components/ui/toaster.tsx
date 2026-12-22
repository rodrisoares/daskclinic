import { Toast } from '@base-ui/react/toast';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import type { NotifyAction } from '@/hooks/use-notify';
import { cn } from '@/lib/utils';

const ICONS: Record<string, IconName> = { error: 'alert', info: 'info' };

function ToastList() {
  const { toasts, close } = Toast.useToastManager<{ action?: NotifyAction }>();
  return (
    <Toast.Portal>
      <Toast.Viewport
        aria-label="Avisos curtos"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+var(--toast-lift,0px))] z-[60] flex flex-col items-center gap-2 outline-none md:inset-x-4 md:bottom-[calc(24px+var(--toast-lift,0px))]"
      >
        {toasts.map((toast) => (
          <Toast.Root
            key={toast.id}
            toast={toast}
            swipeDirection={[]}
            className="pointer-events-auto max-w-full rounded-xl bg-surface-inverse px-4 py-3 text-sm text-toast-foreground shadow-toast transition-opacity duration-150 data-ending-style:opacity-0 data-limited:hidden data-starting-style:opacity-0 max-md:w-full"
          >
            <Toast.Content className="flex items-center gap-3">
              <Icon
                name={ICONS[toast.type ?? ''] ?? 'check'}
                strokeWidth={2}
                className={cn(
                  toast.type === 'success' && 'text-toast-success',
                  toast.type === 'error' && 'text-toast-error',
                )}
              />
              <Toast.Description className="min-w-0 flex-1 wrap-anywhere" />
              {toast.data?.action && (
                <button
                  type="button"
                  onClick={() => {
                    close(toast.id);
                    toast.data?.action?.onClick();
                  }}
                  className="min-h-8 flex-none px-1 font-medium text-toast-action"
                >
                  {toast.data.action.label}
                </button>
              )}
              <Toast.Close className="min-h-8 flex-none px-1 font-medium text-toast-action">
                OK
              </Toast.Close>
            </Toast.Content>
          </Toast.Root>
        ))}
      </Toast.Viewport>
    </Toast.Portal>
  );
}

/** Deixa as telas de dentro mostrarem o aviso curto, com o `useNotify()`. */
export function ToastProvider({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider limit={3}>
      {children}
      <ToastList />
    </Toast.Provider>
  );
}

import { useBeforeUnload, useBlocker } from 'react-router';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

/** Pergunta antes de perder os códigos, que só aparecem uma vez. */
export function CodesLeaveGuard() {
  const blocker = useBlocker(true);
  useBeforeUnload((event) => event.preventDefault());
  return (
    <ConfirmDialog
      title="Sair sem guardar os códigos?"
      description="Os 10 códigos de recuperação não aparecem de novo."
      confirmLabel="Sair mesmo assim"
      cancelLabel="Voltar aos códigos"
      danger
      open={blocker.state === 'blocked'}
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  );
}

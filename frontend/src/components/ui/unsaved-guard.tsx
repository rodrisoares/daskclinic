import { useEffect } from 'react';
import { NavigationType, useBeforeUnload, useBlocker } from 'react-router';
import { ConfirmDialog } from './confirm-dialog';

interface UnsavedGuardProps {
  /** A pessoa pediu para fechar a janela. */
  asking: boolean;
  /** Está salvando: o Voltar espera, sem perguntar. */
  busy: boolean;
  /** Trocar só o que vem depois do `?` não sai da tela: não pergunta. */
  allowsSamePath?: boolean;
  onDiscard: () => void;
  onKeepEditing: () => void;
}

/**
 * Pergunta antes de perder o que foi preenchido, seja pelo X ou pelo Voltar, com
 * uma pergunta só para os dois. O F5 fica com o aviso do navegador. Só pode haver um na tela, porque o
 * React Router aceita um bloqueio por vez: monte só com algo a proteger.
 */
export function UnsavedGuard({
  asking,
  busy,
  allowsSamePath = false,
  onDiscard,
  onKeepEditing,
}: UnsavedGuardProps) {
  // Salvando, só a própria tela pode navegar, como ao abrir o que foi criado.
  const blocker = useBlocker(
    ({ historyAction, currentLocation, nextLocation }) =>
      (!busy || historyAction === NavigationType.Pop) &&
      !(allowsSamePath && currentLocation.pathname === nextLocation.pathname),
  );
  const blocked = blocker.state === 'blocked';

  useEffect(() => {
    if (blocked && busy) blocker.reset();
  }, [blocked, busy, blocker]);

  useBeforeUnload((event) => event.preventDefault());

  return (
    <ConfirmDialog
      title="Descartar o que você preencheu?"
      description="O que foi preenchido aqui não foi salvo e vai se perder."
      confirmLabel="Descartar"
      cancelLabel="Continuar editando"
      danger
      open={(asking || blocked) && !busy}
      onConfirm={() => {
        onDiscard();
        blocker.proceed?.();
      }}
      onCancel={() => {
        onKeepEditing();
        blocker.reset?.();
      }}
    />
  );
}

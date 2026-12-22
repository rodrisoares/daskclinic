import { isCancel } from 'axios';
import { ApiError } from '@/lib/api/api-error';
import { prepareClientError, sendClientError } from './client-errors';

const URL_IN_STACK = /[a-z][a-z-]*:\/\/[^\s)]+/i;

/**
 * O erro nasceu num arquivo nosso? O primeiro endereço da pilha diz. Os de uma
 * extensão do navegador ou de um antivírus que injeta código ficam de fora, e
 * também os que não dizem de onde vieram.
 */
function isOurs(error: unknown, filename = ''): boolean {
  const stack = error instanceof Error ? (error.stack ?? '') : '';
  // A mensagem abre a pilha e pode citar um endereço qualquer.
  const frames = error instanceof Error ? stack.replace(error.message, '') : '';
  const source = URL_IN_STACK.exec(frames)?.[0] ?? filename;
  return source.startsWith(`${window.location.origin}/`);
}

/** O que não é defeito: pedido cancelado e falta de conexão. */
function isExpected(error: unknown): boolean {
  return isCancel(error) || (error instanceof ApiError && error.isConnectivity);
}

function report(error: unknown, filename?: string): void {
  if (isExpected(error) || !isOurs(error, filename)) return;
  sendClientError(prepareClientError(error, 'loose'));
}

/**
 * Passa a mandar os erros que não derrubam a tela, como um botão que falha sem
 * avisar. Devolve a função que desliga.
 */
export function watchLooseErrors(): () => void {
  const onError = (event: ErrorEvent) => {
    // Sem o erro junto é aviso do navegador, como o do ResizeObserver.
    if (event.error) report(event.error, event.filename);
  };
  const onRejection = (event: PromiseRejectionEvent) => report(event.reason);
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);
  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
  };
}

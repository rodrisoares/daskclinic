/**
 * O que o cliente da API precisa saber da sessão, sem depender do React: o
 * token do CSRF, e a quem avisar quando a sessão acaba ou muda.
 */
interface SessionListener {
  /** A API não aceita mais esta sessão. */
  onEnded: () => void;
  /** A sessão mudou em outro lugar: falta um passo, ou é de outra pessoa. */
  onStale: () => void;
}

let csrfToken = '';
let listener: SessionListener | null = null;

export const getCsrfToken = (): string => csrfToken;

export function setCsrfToken(token: string): void {
  csrfToken = token;
}

export function listenToSession(next: SessionListener): () => void {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

export const notifySessionEnded = (): void => listener?.onEnded();
export const notifySessionStale = (): void => listener?.onStale();

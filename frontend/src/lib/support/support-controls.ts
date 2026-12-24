import { createContext, useContext } from 'react';

/** O que se pede à faixa do acesso de suporte de outro lugar da moldura. */
export interface SupportControls {
  /** Abre "Encerrar o acesso de suporte?". */
  askToEnd: () => void;
}

export const SupportControlsContext = createContext<SupportControls | null>(
  null,
);

/** Vazio fora de um acesso de suporte. */
export const useSupportControls = (): SupportControls | null =>
  useContext(SupportControlsContext);

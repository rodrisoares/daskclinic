/**
 * O localStorage, sem derrubar a tela: com os dados do site bloqueados, o
 * navegador lança um erro até na leitura. Sem ele, a escolha vale só até a
 * página fechar.
 */
export function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Grava o valor, ou apaga a chave com `null`. */
export function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Sem armazenamento, não há o que guardar.
  }
}

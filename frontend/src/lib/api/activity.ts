/** Sem mexer no sistema por mais que isto, os pedidos deixam de contar como uso. */
export const IDLE_AFTER_MS = 60_000;

let lastUse = Date.now();
const noteUse = () => {
  lastUse = Date.now();
};

/**
 * Se ninguém mexe no sistema agora. O que a tela busca sozinha, como o sino,
 * não pode manter aberta a sessão de quem foi embora.
 */
export const isIdle = (): boolean => Date.now() - lastUse > IDLE_AFTER_MS;

if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchmove']) {
    window.addEventListener(type, noteUse, { capture: true, passive: true });
  }
}

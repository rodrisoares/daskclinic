/** Uma janela em andamento: quantos pedidos, e quando ela acaba (epoch, ms). */
export interface WindowState {
  count: number;
  resetAt: number;
}

/** Teto de contadores na memória, para um ataque com muitos IPs não enchê-la. */
export const MAX_WINDOWS = 50_000;

/**
 * Contadores de janela fixa, na memória do processo. A janela começa no
 * primeiro pedido e acaba na hora marcada, sem se renovar a cada pedido.
 * Reiniciar a API zera tudo, e cada instância conta os seus.
 */
export class FixedWindowCounter {
  private readonly windows = new Map<string, WindowState>();

  constructor(private readonly maxWindows: number = MAX_WINDOWS) {}

  /** Conta um pedido e devolve a janela já com ele. */
  hit(key: string, windowMs: number, now: number): WindowState {
    const current = this.windows.get(key);
    if (current && current.resetAt > now) {
      current.count += 1;
      return { ...current };
    }
    // Sai antes de entrar, para a chave ir para o fim da ordem do Map.
    this.windows.delete(key);
    if (this.windows.size >= this.maxWindows) this.makeRoom(now);
    const next = { count: 1, resetAt: now + windowMs };
    this.windows.set(key, next);
    return { ...next };
  }

  /** A janela em andamento de uma chave, sem contar nada. */
  peek(key: string, now: number): WindowState | undefined {
    const current = this.windows.get(key);
    return current && current.resetAt > now ? { ...current } : undefined;
  }

  /** Esquece uma chave (o login que deu certo zera as falhas). */
  reset(key: string): void {
    this.windows.delete(key);
  }

  /** Esquece todas as chaves com este começo. */
  resetPrefix(prefix: string): void {
    for (const key of this.windows.keys()) {
      if (key.startsWith(prefix)) this.windows.delete(key);
    }
  }

  /** Tira as janelas que já acabaram. */
  prune(now: number): void {
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }

  get size(): number {
    return this.windows.size;
  }

  /** Abre espaço: as vencidas e, se não bastar, um décimo das mais antigas. */
  private makeRoom(now: number): void {
    this.prune(now);
    if (this.windows.size < this.maxWindows) return;
    let excess = Math.ceil(this.maxWindows / 10);
    for (const key of this.windows.keys()) {
      if (excess <= 0) break;
      this.windows.delete(key);
      excess -= 1;
    }
  }
}

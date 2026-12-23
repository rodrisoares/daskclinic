import { FixedWindowCounter } from '../rate-limit/fixed-window';

export const RESEND_WAIT_MS = 60_000;
export const SEND_WINDOW_MS = 60 * 60_000;

const secondsUntil = (instant: number, now: number) =>
  Math.ceil((instant - now) / 1000);

/**
 * Quantos códigos saem por hora, e a espera entre um e outro. Fica na memória:
 * reiniciar a API zera.
 */
export class SendLimiter {
  private readonly waits = new FixedWindowCounter();
  private readonly sends = new FixedWindowCounter();

  constructor(private readonly maxPerHour: number) {}

  /** Se a hora está cheia, em quantos segundos ela acaba. */
  fullFor(key: string): number | null {
    const now = Date.now();
    const hour = this.sends.peek(key, now);
    return hour && hour.count >= this.maxPerHour
      ? secondsUntil(hour.resetAt, now)
      : null;
  }

  /** Quanto falta para poder pedir outro. Com 0, já pode. */
  waitFor(key: string): number {
    const now = Date.now();
    const wait = this.waits.peek(key, now);
    return this.fullFor(key) ?? (wait ? secondsUntil(wait.resetAt, now) : 0);
  }

  left(key: string): number {
    return this.maxPerHour - (this.sends.peek(key, Date.now())?.count ?? 0);
  }

  count(key: string): void {
    const now = Date.now();
    // Um cadastro refeito recomeça a espera.
    this.waits.reset(key);
    this.waits.hit(key, RESEND_WAIT_MS, now);
    this.sends.hit(key, SEND_WINDOW_MS, now);
  }
}

import { createHash, timingSafeEqual } from 'node:crypto';

/** SHA-256 em hexadecimal: para valores sorteados e longos, nunca para senhas. */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Compara dois textos sem revelar, pelo tempo, onde eles diferem. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

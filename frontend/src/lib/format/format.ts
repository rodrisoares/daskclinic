/** Os formatos brasileiros de tudo o que aparece na tela. */

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

const NUMBER = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Centavos no formato do campo, sem o "R$": 123456 vira "1.234,56". */
export function formatCents(cents: number): string {
  return NUMBER.format(cents / 100);
}

/** Centavos com o "R$": 123456 vira "R$ 1.234,56". */
export function formatMoney(cents: number): string {
  // O espaço fixo não deixa o "R$" ficar sozinho no fim da linha.
  return `${cents < 0 ? '-' : ''}R$\u00a0${formatCents(Math.abs(cents))}`;
}

/**
 * Lê um valor digitado e devolve os centavos, ou `null` se não houver número.
 * Entende "1.234,56", "1234,5", "R$ 80" e também "80.50", que vem de quem cola
 * de outro sistema.
 */
export function parseMoney(text: string): number | null {
  const clean = text.replace(/[^\d.,]/g, '');
  if (!/\d/.test(clean)) return null;
  const comma = clean.lastIndexOf(',');
  const dot = clean.lastIndexOf('.');
  const dotIsDecimal =
    comma === -1 && clean.indexOf('.') === dot && /\.\d{1,2}$/.test(clean);
  const separator = dotIsDecimal ? dot : comma;
  const whole = separator === -1 ? clean : clean.slice(0, separator);
  const fraction = separator === -1 ? '' : clean.slice(separator + 1);
  return Number(
    onlyDigits(whole) + onlyDigits(fraction).slice(0, 2).padEnd(2, '0'),
  );
}

/** "2026-12-21" vira "21/12/2026". Não passa por `Date`, então o fuso não muda o dia. */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Um instante, no fuso do aparelho: "21/12/2026 às 14:05". */
export function formatDateTime(date: Date): string {
  const day = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  return `${day} às ${formatTime(date)}`;
}

/** Só a hora de um instante, no fuso do aparelho: "14:05". */
export function formatTime(date: Date): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Um instante recente: "hoje, 07:02", "ontem, 18:20" ou "03/12/2026". */
export function formatRecent(date: Date, now = new Date()): string {
  const day = (value: Date) => value.toLocaleDateString('pt-BR');
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(date) === day(now)) return `hoje, ${formatTime(date)}`;
  if (day(date) === day(yesterday)) return `ontem, ${formatTime(date)}`;
  return day(date);
}

/** "21/12/2026" vira "2026-12-21". Uma data que não existe devolve `null`. */
export function parseDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const date = new Date(`${iso}T00:00:00Z`);
  const exists =
    !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
  return exists ? iso : null;
}

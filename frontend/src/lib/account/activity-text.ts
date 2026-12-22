const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const ago = (count: number, unit: string) =>
  `Há ${count} ${unit}${count === 1 ? '' : 's'}`;

/** A última atividade de um aparelho: "Agora", "Há 2 horas" ou "03/12/2026, 19:40". */
export function activityText(at: string, now: number): string {
  const elapsed = now - Date.parse(at);
  if (elapsed < MINUTE) return 'Agora';
  if (elapsed < HOUR) return ago(Math.floor(elapsed / MINUTE), 'minuto');
  if (elapsed < 24 * HOUR) return ago(Math.floor(elapsed / HOUR), 'hora');
  return new Date(at).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

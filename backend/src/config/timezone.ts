/** Fuso do processo da API. As datas são gravadas em UTC (RNF-06). */
export const APP_TIME_ZONE = 'UTC';

/** Valores de `TZ` aceitos: o próprio UTC, com os dois nomes que ele costuma ter. */
const UTC_NAMES: ReadonlySet<string> = new Set(['UTC', 'Etc/UTC']);

type Env = Record<string, string | undefined>;

/**
 * O problema do `TZ` do ambiente, ou `null` quando ele está vazio ou já é UTC.
 * Outro fuso é recusado, e não trocado em silêncio: quem o pôs esperava outro
 * resultado. O "hoje" de cada clínica é calculado no fuso dela, e não no do
 * processo.
 */
export function timeZoneProblem(env: Env = process.env): string | null {
  const current = env.TZ?.trim();
  if (!current || UTC_NAMES.has(current)) return null;
  return `TZ precisa ser UTC (ou ficar vazia), e não "${current}". A API grava as datas em UTC e mostra cada clínica no fuso dela.`;
}

/**
 * Fixa o fuso do processo em UTC. O Node lê o `TZ` a cada conversão de data,
 * então a troca vale mesmo depois de outras datas terem sido criadas. Quem
 * chama confere antes o `timeZoneProblem()`, pelo `validateEnv()`.
 */
export function applyAppTimeZone(env: Env = process.env): void {
  env.TZ = APP_TIME_ZONE;
}

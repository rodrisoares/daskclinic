import { useEffect, useState } from 'react';

/**
 * Os segundos que faltam até um horário (em milissegundos), contados na tela.
 * Lê o relógio a cada segundo: com a aba parada, a conta não se atrasa.
 */
export function useSecondsLeft(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const running = left > 0;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running, until]);

  return left;
}

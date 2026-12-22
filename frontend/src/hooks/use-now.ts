import { useEffect, useState } from 'react';

const EVERY_MS = 30_000;

/** A hora de agora, para textos como "há 2 min" não ficarem parados. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), EVERY_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

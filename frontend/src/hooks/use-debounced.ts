import { useEffect, useState } from 'react';

/** O valor, depois de parar de mudar. Evita um pedido por letra digitada. */
export function useDebounced<T>(value: T, waitMs = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), waitMs);
    return () => clearTimeout(timer);
  }, [value, waitMs]);
  return settled;
}

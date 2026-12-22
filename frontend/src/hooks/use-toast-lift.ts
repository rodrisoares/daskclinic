import { useEffect, useRef } from 'react';

const GAP = 8;

/**
 * Para uma barra presa embaixo da tela: enquanto ela existe, os avisos curtos
 * aparecem acima dela.
 */
export function useToastLift() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const { style } = document.documentElement;
    const lift = () =>
      style.setProperty('--toast-lift', `${bar.offsetHeight + GAP}px`);
    lift();
    const observer = new ResizeObserver(lift);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      style.removeProperty('--toast-lift');
    };
  }, []);
  return ref;
}

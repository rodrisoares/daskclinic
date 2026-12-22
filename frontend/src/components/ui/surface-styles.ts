import { cn } from '@/lib/utils';

export type Placement = 'center' | 'side';

/** O fundo escurecido atrás da janela. */
export const BACKDROP =
  'fixed inset-0 z-50 bg-overlay transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none';

/** No celular, tudo é uma folha que sobe de baixo. */
const SHEET =
  'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[calc(100dvh-48px)] max-md:rounded-t-3xl max-md:data-ending-style:translate-y-full max-md:data-starting-style:translate-y-full';

const PLACEMENTS: Record<Placement, string> = {
  center:
    'md:relative md:w-full md:rounded-[16px] md:shadow-modal md:data-ending-style:opacity-0 md:data-starting-style:opacity-0',
  side: 'md:fixed md:inset-y-0 md:right-0 md:w-full md:shadow-side md:data-ending-style:translate-x-full md:data-starting-style:translate-x-full',
};

/** A caixa da janela, do painel lateral ou da folha. */
export function surfaceStyles(placement: Placement): string {
  return cn(
    'on-overlay flex flex-col bg-surface-overlay text-foreground outline-none transition-[translate,opacity] duration-150 motion-reduce:transition-none',
    SHEET,
    PLACEMENTS[placement],
  );
}

/** A área que rola quando a janela do centro é mais alta que a tela. */
export function viewportStyles(placement: Placement): string {
  return cn(
    'fixed inset-0 z-50',
    placement === 'center' &&
      'md:flex md:items-start md:justify-center md:overflow-y-auto md:px-4 md:py-16 md:[@media(max-height:600px)]:py-4',
  );
}

import { cn } from '@/lib/utils';

const BASE =
  'w-full rounded-lg border border-input-border bg-surface-input text-base text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring disabled:cursor-not-allowed disabled:bg-input-disabled disabled:text-subtle disabled:opacity-100 aria-invalid:border-input-border-error md:text-[15px]';

/** Campo de uma linha. A `--control-height` muda a altura dentro de uma tela. No celular é mais alto, e a letra de 16 px evita o zoom do iPhone. */
export const CONTROL = cn(BASE, 'h-12 px-3 md:h-(--control-height,2.5rem)');

export const TEXTAREA = cn(
  BASE,
  'min-h-20 resize-y px-3 py-2.5 leading-normal md:text-sm',
);

export const CHECK =
  'mt-px size-[18px] flex-none cursor-pointer accent-brand disabled:cursor-not-allowed';

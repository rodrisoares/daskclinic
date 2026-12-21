import { cn } from '@/lib/utils';

/** Uma linha do menu aberto: link, grupo, ajuda ou recolher. */
export function navRow(active: boolean): string {
  return cn(
    'flex w-full items-center gap-2.5 rounded-md px-2.5 py-[9px] text-left text-sm leading-[18px] no-underline',
    active
      ? 'bg-surface-active font-medium text-nav-active-text'
      : 'text-nav-text hover:bg-nav-hover',
  );
}

/** Um botão do menu recolhido, só com o ícone. */
export function navIcon(active: boolean): string {
  return cn(
    'flex size-11 flex-none items-center justify-center rounded-xl no-underline',
    active
      ? 'bg-surface-active text-nav-active-text'
      : 'text-nav-text hover:bg-nav-hover',
  );
}

/** Um link de lista: as áreas de um grupo e os painéis. */
export function navSubLink(active: boolean): string {
  return cn(
    'rounded-md leading-[1.35] no-underline -outline-offset-2',
    active
      ? 'bg-surface-active font-medium text-nav-active-text shadow-[inset_3px_0_0_var(--brand)]'
      : 'hover:bg-nav-hover',
  );
}

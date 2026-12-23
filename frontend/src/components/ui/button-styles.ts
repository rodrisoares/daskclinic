import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';

/** As classes dos botões das telas. Servem também para um link com cara de botão. */
export const buttonStyles = cva(
  'inline-flex flex-none items-center justify-center font-medium whitespace-nowrap no-underline disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) aria-disabled:cursor-not-allowed aria-disabled:opacity-(--button-disabled-opacity)',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-brand-foreground hover:bg-brand-hover',
        secondary:
          'border border-button-secondary-border bg-button-secondary text-foreground hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
        danger:
          'bg-button-danger text-button-danger-foreground hover:brightness-90',
        link: 'text-link hover:underline',
        /** Com cadeado: o clique explica por que não dá. */
        locked:
          'border border-surface-border bg-surface-raised-2 text-subtle aria-disabled:cursor-pointer aria-disabled:opacity-100',
      },
      size: {
        /** O botão das telas de entrada, da largura do cartão. */
        xl: 'h-[46px] w-full gap-2 rounded-lg px-4 text-[15px]',
        lg: 'h-10 gap-2 rounded-lg px-4 text-sm',
        md: 'h-[38px] gap-1.5 rounded-[9px] px-3.5 text-sm',
        sm: 'h-[34px] gap-1.5 rounded-[9px] px-3 text-[13px]',
      },
    },
    compoundVariants: [
      { variant: 'primary', size: 'md', className: 'rounded-lg px-4' },
      { variant: 'secondary', size: 'lg', className: 'px-3.5' },
      { variant: 'link', className: 'px-1' },
    ],
    defaultVariants: { variant: 'primary', size: 'lg' },
  },
);

export type ButtonStyle = VariantProps<typeof buttonStyles>;

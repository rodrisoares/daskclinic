import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Link } from 'react-router';
import { ENTRY, signupPath } from '@/lib/navigation/entry-paths';
import { cn } from '@/lib/utils';
import { useSiteAccess } from './site-access';

const siteButton = cva(
  'inline-flex items-center justify-center rounded-xl text-center no-underline',
  {
    variants: {
      variant: {
        primary:
          'bg-brand font-medium text-brand-foreground hover:bg-brand-hover',
        secondary:
          'border border-site-line bg-surface font-medium text-foreground hover:bg-[#f5f7fa]',
        light: 'bg-white font-semibold text-site-navy hover:bg-site-sky',
        outline:
          'border border-white/70 font-medium text-white hover:bg-white/10',
      },
      size: {
        sm: 'h-10 px-3.5 text-[14px] md:h-[42px] md:px-5 md:text-[15px]',
        md: 'h-12 px-[22px] text-[16px]',
        lg: 'h-[54px] px-[26px] text-[17px]',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

interface SiteLinkProps extends VariantProps<typeof siteButton> {
  className?: string;
}

/** O teste grátis. Para quem já está conectado, é a volta ao sistema. */
export function TrialLink({
  variant,
  size,
  className,
  label = 'Testar 7 dias grátis',
  seats,
}: SiteLinkProps & { label?: string; seats?: number }) {
  const { isSignedIn, systemPath } = useSiteAccess();
  return (
    <Link
      to={isSignedIn ? systemPath : signupPath(seats)}
      className={cn(siteButton({ variant, size }), className)}
    >
      {isSignedIn ? 'Ir para o sistema' : label}
    </Link>
  );
}

/** O login. Some para quem já está conectado, que tem o outro botão. */
export function EnterLink({ variant, size, className }: SiteLinkProps) {
  const { isSignedIn } = useSiteAccess();
  if (isSignedIn) return null;
  return (
    <Link
      to={ENTRY.login}
      className={cn(siteButton({ variant, size }), className)}
    >
      Entrar
    </Link>
  );
}

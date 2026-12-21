import { cn } from '@/lib/utils';

/** O "D" do logo. O tamanho e o canto vêm de quem usa. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[30px] flex-none items-center justify-center rounded-md bg-brand font-heading text-base font-bold text-brand-foreground',
        className,
      )}
    >
      D
    </span>
  );
}

export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn('font-heading text-[17px] font-semibold', className)}>
      Dask<span className="text-brand">Clinic</span>
    </span>
  );
}

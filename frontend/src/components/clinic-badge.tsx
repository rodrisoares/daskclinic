import type { Clinic, ClinicColor } from '@/lib/session/session';
import { cn } from '@/lib/utils';

const COLORS: Record<ClinicColor, string> = {
  azul: 'bg-brand-soft text-brand-soft-text',
  verde: 'bg-tag-success-bg text-tag-success-text',
  roxo: 'bg-pro-lilas-bg text-pro-lilas-text',
};

/** As iniciais da clínica num quadrado. É decorativo: o nome vem ao lado. */
export function ClinicBadge({
  clinic,
  className,
}: {
  clinic: Pick<Clinic, 'initials' | 'color'>;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[34px] flex-none items-center justify-center rounded-[9px] font-heading text-[13px] font-semibold',
        COLORS[clinic.color],
        className,
      )}
    >
      {clinic.initials}
    </span>
  );
}

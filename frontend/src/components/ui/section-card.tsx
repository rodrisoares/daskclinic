import { useId } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SOON_MESSAGE } from '@/components/soon-link';
import { StatusTag } from '@/components/ui/status-tag';
import { cn } from '@/lib/utils';

const ICON_TONES = {
  brand: 'bg-brand-soft text-brand-soft-text',
  success: 'bg-tag-success-bg text-tag-success-text',
  rosa: 'bg-pro-rosa-block text-pro-rosa-text',
};

export const SoonTag = () => <StatusTag>Em breve</StatusTag>;

export const SoonText = () => (
  <p className="text-sm leading-[1.45] text-label">{SOON_MESSAGE}</p>
);

/** Um cartão com título, como os do Início e os de Meu plano. */
export function SectionCard({
  icon,
  iconTone = 'brand',
  title,
  soon,
  className,
  children,
}: {
  icon?: IconName;
  iconTone?: keyof typeof ICON_TONES;
  title: string;
  /** A parte ainda não existe. */
  soon?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        {icon && (
          <span
            className={cn(
              'flex size-8 flex-none items-center justify-center rounded-lg',
              ICON_TONES[iconTone],
            )}
          >
            <Icon name={icon} strokeWidth={2} />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2
            id={id}
            className="font-heading text-[17px] leading-[1.3] font-semibold"
          >
            {title}
          </h2>
          {soon && <SoonTag />}
        </div>
      </div>
      {children}
    </section>
  );
}

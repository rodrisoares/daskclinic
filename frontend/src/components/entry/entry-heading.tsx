import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { StatusTag } from '@/components/ui/status-tag';
import { cn } from '@/lib/utils';

const TONES = {
  info: 'bg-brand-soft text-brand-soft-text',
  success: 'bg-tag-success-bg text-tag-success-text',
  warning: 'bg-tag-warning-bg text-tag-warning-text',
};

interface EntryHeadingProps {
  icon?: IconName;
  tone?: keyof typeof TONES;
  badge?: string;
  /** A etiqueta amarela, com o cadeado: algo obrigatório. */
  required?: string;
  title: string;
  /** Anuncia o título quando a etapa muda na mesma página. */
  announce?: boolean;
  children?: ReactNode;
}

/** O alto do cartão: o ícone redondo, o título e o texto, no meio. */
export function EntryHeading({
  icon,
  tone = 'info',
  badge,
  required,
  title,
  announce,
  children,
}: EntryHeadingProps) {
  return (
    <div
      role={announce ? 'status' : undefined}
      className="flex flex-col items-center gap-2.5 text-center"
    >
      {icon && (
        <span
          className={cn(
            'flex size-16 items-center justify-center rounded-full',
            TONES[tone],
          )}
        >
          <Icon name={icon} size={30} />
        </span>
      )}
      {badge && (
        <span className="rounded-full bg-tag-info-bg px-2.5 py-[3px] text-xs font-medium text-tag-info-text">
          {badge}
        </span>
      )}
      {required && (
        <StatusTag tone="warning" className="max-w-full whitespace-normal">
          <Icon name="lock" size={13} strokeWidth={2} />
          {required}
        </StatusTag>
      )}
      <h1 className="font-heading text-2xl leading-[1.3] font-semibold">
        {title}
      </h1>
      {children && (
        <p className="text-[15px] leading-[1.55] text-subtle">{children}</p>
      )}
    </div>
  );
}

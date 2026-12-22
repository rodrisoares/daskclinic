import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';

const TONES = {
  info: {
    icon: 'info',
    className: 'border-info-soft-border bg-info-soft text-info-text',
  },
  success: {
    icon: 'check',
    className:
      'border-success-soft-border bg-success-soft text-success-soft-text',
  },
  warning: {
    icon: 'alert',
    className:
      'border-warning-soft-border bg-warning-soft text-warning-soft-text',
  },
  error: {
    icon: 'alert',
    className: 'border-error-soft-border bg-error-soft text-error-soft-text',
  },
} satisfies Record<string, { icon: IconName; className: string }>;

interface NoticeProps {
  tone?: keyof typeof TONES;
  className?: string;
  children: ReactNode;
}

/** A faixa colorida dentro de um cartão ou de uma janela. A de erro é lida na hora. */
export function Notice({ tone = 'info', className, children }: NoticeProps) {
  const { icon, className: colors } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'note'}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-[13px] leading-[1.45]',
        colors,
        className,
      )}
    >
      <Icon name={icon} size={16} strokeWidth={2} className="mt-px" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

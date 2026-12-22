import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import {
  APPOINTMENT_STATUSES,
  type AppointmentStatus,
} from './appointment-status';

const TONES = {
  neutral: 'bg-tag-neutral-bg text-tag-neutral-text',
  success: 'bg-tag-success-bg text-tag-success-text',
  warning: 'bg-tag-warning-bg text-tag-warning-text',
  danger: 'bg-tag-danger-bg text-tag-danger-text',
  info: 'bg-tag-info-bg text-tag-info-text',
};

export type TagTone = keyof typeof TONES;

interface StatusTagProps {
  tone?: TagTone;
  className?: string;
  children: ReactNode;
}

/** A etiqueta de situação. O texto diz a situação; a cor só reforça. */
export function StatusTag({
  tone = 'neutral',
  className,
  children,
}: StatusTagProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-[3px] text-xs font-medium whitespace-nowrap',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A situação de um agendamento, com as cores da agenda. */
export function AppointmentTag({ status }: { status: AppointmentStatus }) {
  const { label, className } = APPOINTMENT_STATUSES[status];
  return <StatusTag className={className}>{label}</StatusTag>;
}

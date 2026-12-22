import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';

/** A caixa cinza de explicação das telas de entrada. */
export function EntryNote({ children }: { children: ReactNode }) {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm leading-normal text-label"
    >
      <Icon name="info" strokeWidth={2} className="mt-px" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

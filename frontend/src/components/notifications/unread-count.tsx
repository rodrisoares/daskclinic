import { unreadText } from '@/lib/notifications/use-bell';

/** A bolinha azul com os não lidos de uma clínica, nas listas de clínicas. */
export function UnreadCount({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className="flex h-[22px] min-w-[22px] flex-none items-center justify-center rounded-full bg-brand px-[7px] text-xs font-bold text-brand-foreground">
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">{unreadText(count)}</span>
    </span>
  );
}

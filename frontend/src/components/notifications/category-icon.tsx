import { Icon } from '@/components/icon';
import { categoryOf } from '@/lib/notifications/notification-categories';
import { cn } from '@/lib/utils';

/** O quadrado colorido com o ícone do tipo do aviso. */
export function CategoryIcon({ category }: { category: string }) {
  const { icon, className } = categoryOf(category);
  return (
    <span
      className={cn(
        'flex size-9 flex-none items-center justify-center rounded-lg',
        className,
      )}
    >
      <Icon name={icon} />
    </span>
  );
}

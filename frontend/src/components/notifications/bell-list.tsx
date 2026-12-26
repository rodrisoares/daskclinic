import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useNow } from '@/hooks/use-now';
import { errorMessage } from '@/lib/api/api-error';
import { sinceText } from '@/lib/notifications/notification-times';
import { useBell } from '@/lib/notifications/use-bell';
import type { NotificationActions } from '@/lib/notifications/use-notification-actions';
import { useIsSupport } from '@/lib/support/use-support';
import { cn } from '@/lib/utils';

interface BellListProps {
  timeZone: string;
  actions: NotificationActions;
  className?: string;
}

/** A lista do painel do sino. Clicar num aviso o marca como lido e abre a tela dele. */
export function BellList({ timeZone, actions, className }: BellListProps) {
  const { data, isError, error, isFetching, refetch } = useBell();
  const now = useNow();
  const isSupport = useIsSupport();
  const client = useQueryClient();
  const { pathname } = useLocation();

  if (!data && isError) {
    return (
      <ErrorState
        description={errorMessage(error)}
        retrying={isFetching}
        onRetry={() => void refetch()}
      />
    );
  }
  if (!data) {
    return (
      <div className="flex flex-col gap-2.5 px-4 py-4">
        <LoadingLabel />
        <Skeleton className="w-2/5" />
        <Skeleton />
        <Skeleton className="w-3/5" />
      </div>
    );
  }
  if (data.items.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-[13px] text-subtle">
        Nenhum aviso por aqui.
      </p>
    );
  }
  return (
    <ul className={cn('overflow-y-auto py-1', className)}>
      {data.items.map((item) => (
        <li key={item.id}>
          <Link
            to={item.link}
            onClick={() => {
              if (!item.isRead && !isSupport)
                void actions.setRead(item.id, true);
              // Com a tela do aviso já aberta, o link não a busca de novo.
              if (item.link.split(/[?#]/)[0] === pathname)
                void client.invalidateQueries();
            }}
            className={cn(
              'flex gap-2.5 px-4 py-2.5 text-[13px] leading-[1.45] text-foreground no-underline -outline-offset-2 hover:bg-row-hover',
              !item.isRead && 'bg-info-soft',
            )}
          >
            <span
              className={cn(
                'mt-1.5 size-2 flex-none rounded-full',
                !item.isRead && 'bg-brand',
              )}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere">
              <span className="font-medium">
                {!item.isRead && <span className="sr-only">Não lido: </span>}
                {item.title}
              </span>
              <span className="text-nav-text">{item.body}</span>
              <span className="text-xs text-muted-foreground">
                {sinceText(item.createdAt, now, timeZone)}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

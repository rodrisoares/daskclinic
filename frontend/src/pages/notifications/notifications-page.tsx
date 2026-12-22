import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { BatchBar } from '@/components/notifications/batch-bar';
import { NotificationRow } from '@/components/notifications/notification-row';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { EmptyState, ErrorState } from '@/components/ui/screen-state';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useDebounced } from '@/hooks/use-debounced';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNow } from '@/hooks/use-now';
import { errorMessage } from '@/lib/api/api-error';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { PROFILE_NOTIFICATIONS } from '@/lib/notifications/notification-categories';
import {
  clockTime,
  dayOf,
  dayTitle,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import {
  LIST_KEY,
  notificationsApi,
} from '@/lib/notifications/notifications-api';
import type {
  NotificationTab,
  NotificationView,
} from '@/lib/notifications/notifications-api';
import {
  countText,
  useNotificationActions,
} from '@/lib/notifications/use-notification-actions';
import { inClinic } from '@/lib/session/person';
import { usePerson, useSession } from '@/lib/session/session';
import {
  focusTab,
  hasFilters,
  NO_FILTERS,
  PANEL_ID,
  tabId,
  toRequest,
} from './list-filters';
import type { Filters } from './list-filters';
import { NotificationFilters, NotificationTabs } from './notification-filters';

const EMPTY: Record<NotificationTab, { title: string; description: string }> = {
  all: {
    title: 'Nenhum aviso por aqui',
    description:
      'Quando algo pedir a sua atenção, o aviso chega no sino e fica guardado aqui.',
  },
  unread: {
    title: 'Nenhum aviso não lido',
    description: 'Você está em dia. Os avisos novos aparecem aqui e no sino.',
  },
  read: {
    title: 'Nenhum aviso lido',
    description: 'Os avisos que você ler ficam aqui até você limpar.',
  },
  snoozed: {
    title: 'Nenhum aviso adiado',
    description:
      'Use Adiar num aviso para tirá-lo do sino até a hora que você escolher.',
  },
};

/** Os avisos em sequência, separados por dia. */
function byDay(items: NotificationView[], timeZone: string) {
  const days: { day: string; items: NotificationView[] }[] = [];
  for (const item of items) {
    const day = dayOf(clockTime(item.createdAt, timeZone));
    const last = days.at(-1);
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

function ListSkeleton() {
  return (
    <div className="border-t border-surface-border">
      <LoadingLabel />
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="flex gap-3 border-b border-overlay-divider px-4 py-4 last:border-b-0 md:px-5"
        >
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="w-48 max-w-full" />
            <Skeleton className="w-4/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Tudo o que chegou no sino. Cada papel tem os seus tipos e avisos fixos. */
export function NotificationsPage() {
  const { profile } = usePerson();
  const { clinic } = useSession();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const now = useNow();
  const actions = useNotificationActions();
  const timeZone = clinic?.timezone ?? PLATFORM_TIME_ZONE;
  const { categories, fixedNote } = PROFILE_NOTIFICATIONS[profile];

  const [tab, setTab] = useState<NotificationTab>('all');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const cardRef = useRef<HTMLElement>(null);

  const search = useDebounced(filters.search);
  const request = toRequest(tab, { ...filters, search }, page);
  const query = useQuery({
    queryKey: [...LIST_KEY, request],
    queryFn: ({ signal }) => notificationsApi.list(request, signal),
    placeholderData: keepPreviousData,
  });
  const { data } = query;

  const clearSelection = () => setSelectedIds(new Set());
  const changeTab = (next: NotificationTab) => {
    setTab(next);
    setPage(1);
    clearSelection();
  };
  const changeFilters = (next: Filters) => {
    setFilters(next);
    setPage(1);
    clearSelection();
  };
  const changePage = (next: number) => {
    setPage(next);
    clearSelection();
    cardRef.current?.scrollIntoView({ block: 'start' });
  };

  const items = data?.items ?? [];
  // Um aviso que saiu da página sai também da seleção.
  const selected = items.filter(({ id }) => selectedIds.has(id));
  const allSelected = items.length > 0 && selected.length === items.length;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  /** Depois de uma ação que tira o aviso da lista. */
  const finish = async (action: Promise<boolean>) => {
    if (!(await action)) return;
    clearSelection();
    focusTab(tab);
  };

  const place = clinic
    ? `no seu sino ${inClinic(clinic.name)}`
    : 'no seu sino da plataforma';

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-1 max-md:basis-full">
          {isDesktop && (
            <>
              <nav
                aria-label="Você está em"
                className="text-[13px] text-subtle"
              >
                Avisos › <span aria-current="page">Central de avisos</span>
              </nav>
              <h1 className="font-heading text-2xl leading-tight font-semibold">
                Central de avisos
              </h1>
            </>
          )}
          <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
            Tudo o que chegou {place}. Clique num aviso para abrir a tela de
            onde ele veio.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            disabled={!data?.tabs.unread}
            onClick={() => void finish(actions.readAll())}
          >
            <Icon name="check" size={16} strokeWidth={2} />
            Marcar todos como lidos
          </Button>
          <Button
            variant="secondary"
            disabled={!data?.clearable}
            onClick={() => void finish(actions.clearRead())}
          >
            <Icon name="trash" size={16} strokeWidth={2} />
            Limpar lidos
          </Button>
          <Link
            to={PROFILE_MENUS[profile].notificationSettings}
            className={buttonStyles({ variant: 'secondary' })}
          >
            <Icon name="sliders" size={16} strokeWidth={2} />
            Preferências de avisos
          </Link>
        </div>
      </div>

      <section
        ref={cardRef}
        aria-label="Avisos"
        className="flex min-w-0 scroll-mt-20 flex-col rounded-2xl border border-surface-border bg-surface"
      >
        <div className="px-4 pt-1 md:px-5">
          <NotificationTabs
            tab={tab}
            counts={data?.tabs}
            onChange={changeTab}
          />
        </div>
        <div
          role="tabpanel"
          id={PANEL_ID}
          aria-labelledby={tabId(tab)}
          aria-busy={query.isPlaceholderData}
          className="flex min-w-0 flex-col"
        >
          <div className="flex flex-col gap-3.5 px-4 pt-4 pb-3.5 md:px-5">
            <NotificationFilters
              value={filters}
              categories={categories}
              counts={data?.categories}
              onChange={changeFilters}
            />
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-lg border border-info-soft-border bg-info-soft px-3 py-2.5 text-[13px] leading-[1.45] text-info-text"
            >
              <Icon
                name={tab === 'snoozed' ? 'clock' : 'lock'}
                size={16}
                strokeWidth={2}
                className="mt-px"
              />
              <span className="min-w-0 flex-1">
                {tab === 'snoozed'
                  ? 'Os avisos adiados saem do sino e desta lista e voltam como não lidos na hora marcada.'
                  : fixedNote}
              </span>
            </div>
          </div>

          {!data &&
            (query.isError ? (
              <div className="border-t border-surface-border">
                <ErrorState
                  description={errorMessage(query.error)}
                  retrying={query.isFetching}
                  onRetry={() => void query.refetch()}
                />
              </div>
            ) : (
              <ListSkeleton />
            ))}

          {data && items.length === 0 && (
            <div className="border-t border-surface-border">
              {hasFilters(filters) ? (
                <EmptyState
                  icon="search"
                  tone="info"
                  title="Nenhum aviso com estes filtros"
                  description="Mude a busca, o tipo ou o período, ou limpe os filtros para ver todos."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => changeFilters(NO_FILTERS)}
                    >
                      Limpar filtros
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  {...(tab !== 'unread' && { icon: 'bell', tone: 'info' })}
                  {...EMPTY[tab]}
                />
              )}
            </div>
          )}

          {data && items.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-y border-surface-border bg-surface-raised px-4 py-2.5 md:px-5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() =>
                      setSelectedIds(
                        new Set(allSelected ? [] : items.map(({ id }) => id)),
                      )
                    }
                    className="size-[18px] flex-none cursor-pointer accent-brand"
                  />
                  Selecionar todos desta página
                </label>
                <span className="text-[13px] text-subtle">
                  Mostrando {items.length} de{' '}
                  {countText(data.total, '1 aviso', 'avisos')} · página{' '}
                  {data.page} de {pages}
                </span>
              </div>
              {byDay(items, timeZone).map((group, index) => (
                <section key={`${group.day}-${index}`}>
                  <h2 className="px-4 pt-3.5 pb-1.5 text-xs font-semibold tracking-[.04em] text-subtle uppercase md:px-5">
                    {dayTitle(group.day, now, timeZone)}
                  </h2>
                  <ul aria-label={dayTitle(group.day, now, timeZone)}>
                    {group.items.map((item) => (
                      <NotificationRow
                        key={item.id}
                        item={item}
                        now={now}
                        timeZone={timeZone}
                        selected={selectedIds.has(item.id)}
                        onSelect={() =>
                          setSelectedIds((before) => {
                            const next = new Set(before);
                            if (!next.delete(item.id)) next.add(item.id);
                            return next;
                          })
                        }
                        onRead={(isRead) =>
                          void actions.setRead(item.id, isRead)
                        }
                        onSnooze={(until, when) =>
                          void finish(actions.snooze([item.id], until, when))
                        }
                        onCancelSnooze={() =>
                          void finish(actions.cancelSnooze([item.id]))
                        }
                        onRemove={() => void finish(actions.remove([item.id]))}
                      />
                    ))}
                  </ul>
                </section>
              ))}
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-surface-border px-4 py-3 text-[13px] text-subtle md:px-5">
                <span>
                  {countText(
                    items.length,
                    '1 aviso nesta página.',
                    'avisos nesta página.',
                  )}{' '}
                  Página {data.page} de {pages}.
                </span>
                {pages > 1 && (
                  <nav aria-label="Páginas" className="flex gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={data.page <= 1}
                      onClick={() => changePage(data.page - 1)}
                    >
                      Anterior
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={data.page >= pages}
                      onClick={() => changePage(data.page + 1)}
                    >
                      Próxima
                    </Button>
                  </nav>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {selected.length > 0 && (
        <BatchBar
          selected={selected}
          snoozedTab={tab === 'snoozed'}
          timeZone={timeZone}
          onRead={(ids, isRead) =>
            void finish(actions.setManyRead(ids, isRead))
          }
          onSnooze={(until, when) =>
            void finish(
              actions.snooze(
                selected.map(({ id }) => id),
                until,
                when,
              ),
            )
          }
          onCancelSnooze={() =>
            void finish(actions.cancelSnooze(selected.map(({ id }) => id)))
          }
          onRemove={() =>
            void finish(actions.remove(selected.map(({ id }) => id)))
          }
          onClear={clearSelection}
        />
      )}
    </div>
  );
}

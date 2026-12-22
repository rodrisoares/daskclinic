import type {
  BellView,
  ChangeResult,
  NotificationPage,
  NotificationView,
} from '@/lib/notifications/notifications-api';

export const EMPTY_BELL: BellView = {
  items: [],
  unread: 0,
  unreadByClinic: {},
  nextReturnAt: null,
};

/** Um aviso do estoque, não lido, de agora. */
export const notification = (
  more: Partial<NotificationView> = {},
): NotificationView => ({
  id: 'estoque',
  category: 'stock',
  title: 'Estoque baixo',
  body: 'Toxina botulínica 100U: 2 frascos.',
  link: '/app/estoque',
  screen: 'Estoque',
  isFixed: false,
  isRead: false,
  snoozedUntil: null,
  createdAt: new Date().toISOString(),
  ...more,
});

export const SECURITY = notification({
  id: 'seguranca',
  category: 'security',
  title: 'Segurança',
  body: 'Novo acesso pelo Chrome no Windows.',
  link: '/app/meu-perfil',
  screen: 'Meu perfil',
  isFixed: true,
  isRead: true,
});

export const bellOf = (
  items: NotificationView[],
  more: Partial<BellView> = {},
): BellView => ({
  ...EMPTY_BELL,
  items,
  unread: items.filter((item) => !item.isRead).length,
  ...more,
});

export function pageOf(
  items: NotificationView[],
  more: Partial<NotificationPage> = {},
): NotificationPage {
  const unread = items.filter((item) => !item.isRead).length;
  const categories: Record<string, number> = {};
  for (const { category } of items) {
    categories[category] = (categories[category] ?? 0) + 1;
  }
  return {
    items,
    page: 1,
    pageSize: 20,
    total: items.length,
    tabs: {
      all: items.length,
      unread,
      read: items.length - unread,
      snoozed: 0,
    },
    categories,
    clearable: items.filter((item) => item.isRead && !item.isFixed).length,
    ...more,
  };
}

export const changed = (
  ids: string[],
  more: Partial<ChangeResult> = {},
): ChangeResult => ({
  changed: ids.length,
  fixed: 0,
  undo: [{ ids, isRead: false, snoozedUntil: null }],
  ...more,
});

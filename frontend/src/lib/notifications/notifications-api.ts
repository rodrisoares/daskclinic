import { api } from '@/lib/api/client';

export type NotificationTab = 'all' | 'unread' | 'read' | 'snoozed';

export interface NotificationView {
  id: string;
  category: string;
  title: string;
  body: string;
  /** O endereço da tela que o aviso abre, e o nome dela. */
  link: string;
  screen: string;
  /** Não dá para adiar nem remover. */
  isFixed: boolean;
  isRead: boolean;
  /** Só enquanto está adiado. */
  snoozedUntil: string | null;
  createdAt: string;
}

export interface BellView {
  items: NotificationView[];
  unread: number;
  unreadByClinic: Record<string, number>;
  /** Quando o próximo adiado volta. */
  nextReturnAt: string | null;
}

export interface NotificationPage {
  items: NotificationView[];
  /** A última, quando a pedida não existe mais. */
  page: number;
  pageSize: number;
  total: number;
  /** Sem os filtros. */
  tabs: Record<NotificationTab, number>;
  /** Da aba, com a busca e o período, sem o tipo. */
  categories: Record<string, number>;
  /** Quantos o "Limpar lidos" remove. */
  clearable: number;
}

export interface ListFilters {
  tab: NotificationTab;
  category?: string;
  search?: string;
  /** Os dias, no fuso da clínica: "2026-12-22". */
  from?: string;
  to?: string;
  page: number;
}

/** Como alguns avisos estavam antes, para o "Desfazer". */
export interface UndoGroup {
  ids: string[];
  isRead: boolean;
  snoozedUntil: string | null;
}

export interface ChangeResult {
  changed: number;
  /** Os fixos que ficaram de fora. */
  fixed: number;
  undo: UndoGroup[];
}

const change = (action: string, data: object = {}) =>
  api.post<ChangeResult>(`/notifications/${action}`, data);

/** As rotas do sino e da central de avisos. */
export const notificationsApi = {
  bell: (signal?: AbortSignal) =>
    api.get<BellView>('/notifications/bell', { signal }),
  list: (filters: ListFilters, signal?: AbortSignal) =>
    api.get<NotificationPage>('/notifications', { params: filters, signal }),
  setRead: (ids: string[], isRead: boolean) => change('read', { ids, isRead }),
  readAll: () => change('read-all'),
  /** `until` é a hora do relógio da clínica: "2026-12-23T09:00". */
  snooze: (ids: string[], until: string) => change('snooze', { ids, until }),
  cancelSnooze: (ids: string[]) => change('cancel-snooze', { ids }),
  remove: (ids: string[]) => change('remove', { ids }),
  clearRead: () => change('clear-read'),
  undo: (undo: UndoGroup[]) => api.post('/notifications/undo', { undo }),
};

/** O começo da chave de tudo o que é aviso. */
export const NOTIFICATIONS_KEY = ['notifications'] as const;
export const BELL_KEY = [...NOTIFICATIONS_KEY, 'bell'] as const;
export const LIST_KEY = [...NOTIFICATIONS_KEY, 'list'] as const;

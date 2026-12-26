/**
 * Os tipos de aviso, que são o filtro da central. O nome, o ícone e a cor de
 * cada um, e quais deles cada papel vê, ficam no front.
 */
export const NOTIFICATION_CATEGORIES = [
  // Da clínica.
  'agenda',
  'patients',
  'money',
  'sales',
  'stock',
  'team',
  'subscription',
  'support',
  // Da plataforma.
  'tickets',
  'new_tickets',
  'deadlines',
  'replies',
  'clinics',
  'risk',
  'invoices',
  'health',
  // Dos dois.
  'security',
] as const;

/** A tela de Usuários, no front. */
export const TEAM_LINK = '/app/administracao/usuarios';
/** A central de avisos, para um aviso que não abre outra tela. */
export const BELL_LINK = '/app/avisos';
export const PLAN_LINK = '/app/administracao/plano';
export const OWNERSHIP_LINK = '/app/administracao/titularidade';
/** Os protocolos de quem atende, em Meu perfil. */
export const PROTOCOLS_LINK = '/app/meu-perfil/protocolos';
/** O 2FA, em Meu perfil. */
export const TWO_FACTOR_LINK = '/app/meu-perfil/verificacao';

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

/** A página de uma clínica, no painel da plataforma. */
export const platformClinicLink = (clinicId: string) =>
  `/plataforma/clinicas/${clinicId}`;

/** Um aviso novo, antes de saber de quem é. */
export interface NewNotification {
  /** A clínica, ou `null` no sino da plataforma. */
  clinicId: string | null;
  /** O que aconteceu, como `security.new_device`. */
  kind: string;
  category: NotificationCategory;
  title: string;
  body: string;
  /** O endereço da tela, no front, e o nome dela ("Abre Estoque"). */
  link: string;
  screen: string;
  /** Não dá para adiar nem remover. */
  isFixed?: boolean;
  /** O mesmo aviso em várias clínicas: ler num lugar lê em todos. */
  groupKey?: string;
}

export const NOTIFICATION_TABS = ['all', 'unread', 'read', 'snoozed'] as const;
export type NotificationTab = (typeof NOTIFICATION_TABS)[number];

export interface NotificationView {
  id: string;
  category: string;
  title: string;
  body: string;
  link: string;
  screen: string;
  isFixed: boolean;
  isRead: boolean;
  /** Só enquanto está adiado. */
  snoozedUntil: Date | null;
  createdAt: Date;
}

export interface BellView {
  items: NotificationView[];
  unread: number;
  /** Os não lidos de cada clínica da pessoa, para o seletor. */
  unreadByClinic: Record<string, number>;
  /** Quando o próximo adiado volta: o front busca de novo nessa hora. */
  nextReturnAt: Date | null;
}

export interface NotificationPage {
  items: NotificationView[];
  /** A página devolvida: a última, quando a pedida não existe mais. */
  page: number;
  pageSize: number;
  total: number;
  /** De todos os avisos, sem os filtros. */
  tabs: Record<NotificationTab, number>;
  /** Da aba, com a busca e o período, sem o tipo. */
  categories: Record<string, number>;
  /** Os lidos que "Limpar lidos" remove. */
  clearable: number;
}

/** Como avisos estavam antes de uma ação: é o que o "Desfazer" manda de volta. */
export interface UndoGroup {
  ids: string[];
  isRead: boolean;
  snoozedUntil: Date | null;
}

export interface ChangeResult {
  changed: number;
  /** Os fixos que ficaram de fora. */
  fixed: number;
  undo: UndoGroup[];
}

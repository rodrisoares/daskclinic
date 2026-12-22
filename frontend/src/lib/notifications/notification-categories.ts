import type { IconName } from '@/components/icon';
import type { ProfileKey } from '@/lib/navigation/profile-menus';

interface Category {
  label: string;
  icon: IconName;
  className: string;
}

/** Os tipos de aviso da API, com o nome, o ícone e a cor das telas. */
const CATEGORIES = {
  agenda: {
    label: 'Agenda',
    icon: 'calendar',
    className: 'bg-tag-info-bg text-tag-info-text',
  },
  patients: {
    label: 'Pacientes',
    icon: 'patients',
    className: 'bg-notice-rosa-bg text-notice-rosa-text',
  },
  money: {
    label: 'Dinheiro',
    icon: 'wallet',
    className: 'bg-tag-success-bg text-tag-success-text',
  },
  sales: {
    label: 'Vendas',
    icon: 'funnel',
    className: 'bg-notice-laranja-bg text-notice-laranja-text',
  },
  stock: {
    label: 'Estoque',
    icon: 'box',
    className: 'bg-tag-warning-bg text-tag-warning-text',
  },
  team: {
    label: 'Equipe',
    icon: 'team',
    className: 'bg-team-agua-bg text-team-agua-text',
  },
  subscription: {
    label: 'Assinatura',
    icon: 'receipt',
    className: 'bg-tag-neutral-bg text-tag-neutral-text',
  },
  support: {
    label: 'Suporte',
    icon: 'message',
    className: 'bg-notice-lilas-bg text-notice-lilas-text',
  },
  tickets: {
    label: 'Chamados',
    icon: 'message',
    className: 'bg-tag-info-bg text-tag-info-text',
  },
  new_tickets: {
    label: 'Chamados novos',
    icon: 'message',
    className: 'bg-tag-info-bg text-tag-info-text',
  },
  deadlines: {
    label: 'Prazos',
    icon: 'clock',
    className: 'bg-tag-warning-bg text-tag-warning-text',
  },
  replies: {
    label: 'Respostas',
    icon: 'reply',
    className: 'bg-notice-lilas-bg text-notice-lilas-text',
  },
  clinics: {
    label: 'Clínicas',
    icon: 'building',
    className: 'bg-team-agua-bg text-team-agua-text',
  },
  risk: {
    label: 'Clínicas em risco',
    icon: 'trendDown',
    className: 'bg-pro-laranja-bg text-pro-laranja-text',
  },
  invoices: {
    label: 'Faturas',
    icon: 'receipt',
    className: 'bg-tag-success-bg text-tag-success-text',
  },
  health: {
    label: 'Saúde do sistema',
    icon: 'pulse',
    className: 'bg-tag-danger-bg text-tag-danger-text',
  },
  security: {
    label: 'Segurança',
    icon: 'shield',
    className: 'bg-tag-danger-bg text-tag-danger-text',
  },
} satisfies Record<string, Category>;

export type CategoryKey = keyof typeof CATEGORIES;

const UNKNOWN: Category = {
  label: 'Aviso',
  icon: 'bell',
  className: 'bg-tag-neutral-bg text-tag-neutral-text',
};

/** Um tipo que esta versão do front ainda não conhece vira só "Aviso". */
export const categoryOf = (key: string): Category =>
  key in CATEGORIES ? CATEGORIES[key as CategoryKey] : UNKNOWN;

const fixedNote = (which: string) =>
  `Os avisos ${which} são fixos: não dá para adiar nem remover, e eles não podem ser desligados em Preferências de avisos.`;

/** Os tipos que cada papel filtra, na ordem, e quais avisos dele são fixos. */
export const PROFILE_NOTIFICATIONS: Record<
  ProfileKey,
  { categories: CategoryKey[]; fixedNote: string }
> = {
  owner: {
    categories: [
      'agenda',
      'patients',
      'money',
      'sales',
      'stock',
      'team',
      'subscription',
      'support',
      'security',
    ],
    fixedNote: fixedNote('de segurança, de acesso do suporte e de assinatura'),
  },
  reception: {
    categories: ['agenda', 'money', 'sales', 'team', 'support', 'security'],
    fixedNote: fixedNote(
      'de segurança, de acesso do suporte e de mudança nas suas permissões',
    ),
  },
  professional: {
    categories: ['agenda', 'money', 'sales', 'support', 'security'],
    fixedNote: fixedNote('de segurança e de acesso do suporte'),
  },
  superAdmin: {
    categories: [
      'tickets',
      'clinics',
      'risk',
      'invoices',
      'health',
      'security',
    ],
    fixedNote: fixedNote('de segurança'),
  },
  supportAgent: {
    categories: ['new_tickets', 'deadlines', 'replies', 'security'],
    fixedNote: fixedNote('de segurança'),
  },
};

import type { HelpLink, ProfileMenu } from './menu';

export type ProfileKey =
  'owner' | 'reception' | 'professional' | 'superAdmin' | 'supportAgent';

/**
 * As telas internas ficam em `/app` e `/plataforma`, e não na raiz: o endereço
 * público de cada clínica é `/nome-da-clinica`, e uma clínica chamada "Agenda"
 * bateria com a tela.
 */
export const CLINIC_ROOT = '/app';
/** O Início das telas da clínica. */
export const CLINIC_HOME = '/app/inicio';
export const PLATFORM_ROOT = '/plataforma';

/** Administração › Meu plano. */
export const PLAN_PATH = '/app/administracao/plano';

/** Configurações, para os links entre as telas. */
export const SETTINGS_PATHS = {
  clinic: '/app/configuracoes/clinica',
  hours: '/app/configuracoes/horarios',
  parameters: '/app/configuracoes/parametros',
} as const;

const HELP: HelpLink[] = [
  { label: 'Central de ajuda', to: '/app/ajuda', icon: 'book' },
  { label: 'Meus chamados', to: '/app/ajuda/chamados', icon: 'message' },
  { label: 'Abrir chamado', to: '/app/ajuda/novo-chamado', icon: 'plus' },
  { label: 'Rever o tour', to: '/app/ajuda/tour', icon: 'compass' },
  {
    label: 'Primeiros passos',
    to: '/app/ajuda/primeiros-passos',
    icon: 'checklist',
  },
];

const CLINIC_COMMON = {
  home: CLINIC_HOME,
  profile: '/app/meu-perfil',
  notificationSettings: '/app/meu-perfil/avisos',
  notifications: '/app/avisos',
  help: HELP,
  pages: [
    { label: 'Meu perfil', to: '/app/meu-perfil' },
    { label: 'Central de avisos', to: '/app/avisos' },
    ...HELP,
  ],
};

const PLATFORM_COMMON = {
  profile: '/plataforma/meu-perfil',
  notificationSettings: '/plataforma/meu-perfil/avisos',
  notifications: '/plataforma/meus-avisos',
  help: [],
  pages: [
    { label: 'Meu perfil', to: '/plataforma/meu-perfil' },
    { label: 'Central de avisos', to: '/plataforma/meus-avisos' },
  ],
};

/**
 * O menu de cada papel, como nas telas. Esconder um item não protege nada: quem
 * decide o que a pessoa pode fazer é a API.
 */
export const PROFILE_MENUS: Record<ProfileKey, ProfileMenu> = {
  owner: {
    ...CLINIC_COMMON,
    entries: [
      { label: 'Início', to: '/app/inicio', icon: 'home' },
      {
        label: 'Agenda',
        to: '/app/agenda',
        icon: 'calendar',
      },
      { label: 'Pacientes', to: '/app/pacientes', icon: 'patients' },
      { label: 'Vendas', to: '/app/vendas', icon: 'funnel' },
      { label: 'Financeiro', to: '/app/financeiro', icon: 'wallet' },
      { label: 'Relatórios', to: '/app/relatorios', icon: 'chart' },
      { label: 'Estoque', to: '/app/estoque', icon: 'box' },
      {
        label: 'Configurações',
        icon: 'sliders',
        children: [
          { label: 'Dados da clínica', to: SETTINGS_PATHS.clinic },
          { label: 'Horários e feriados', to: SETTINGS_PATHS.hours },
          { label: 'Serviços', to: '/app/configuracoes/servicos' },
          { label: 'Salas e equipamentos', to: '/app/configuracoes/salas' },
          { label: 'Profissionais', to: '/app/configuracoes/profissionais' },
          {
            label: 'Modelos de ficha e termos',
            to: '/app/configuracoes/modelos',
          },
          { label: 'Link público', to: '/app/configuracoes/link-publico' },
          { label: 'Pagamentos e taxas', to: '/app/configuracoes/pagamentos' },
          { label: 'Comissões', to: '/app/configuracoes/comissoes' },
          {
            label: 'Mensagens de WhatsApp',
            to: '/app/configuracoes/mensagens',
          },
          { label: 'Faltas', to: '/app/configuracoes/faltas' },
          { label: 'Metas', to: '/app/configuracoes/metas' },
          { label: 'Parâmetros e avisos', to: SETTINGS_PATHS.parameters },
        ],
      },
      {
        label: 'Administração',
        icon: 'shield',
        children: [
          { label: 'Usuários', to: '/app/administracao/usuarios' },
          { label: 'Auditoria', to: '/app/administracao/auditoria' },
          { label: 'Meu plano', to: PLAN_PATH },
          {
            label: 'Transferir a titularidade',
            to: '/app/administracao/titularidade',
          },
          {
            label: 'Chamados da equipe',
            to: '/app/administracao/chamados',
          },
        ],
      },
    ],
    bar: ['Início', 'Agenda', 'Pacientes', 'Financeiro'],
  },
  reception: {
    ...CLINIC_COMMON,
    entries: [
      { label: 'Início', to: '/app/inicio', icon: 'home' },
      {
        label: 'Agenda',
        to: '/app/agenda',
        icon: 'calendar',
      },
      { label: 'Pacientes', to: '/app/pacientes', icon: 'patients' },
      {
        label: 'Caixa e cobranças',
        shortLabel: 'Caixa',
        to: '/app/caixa',
        icon: 'wallet',
      },
      { label: 'Vendas', to: '/app/vendas', icon: 'funnel' },
    ],
    bar: ['Início', 'Agenda', 'Pacientes', 'Caixa e cobranças', 'Vendas'],
  },
  professional: {
    ...CLINIC_COMMON,
    entries: [
      { label: 'Início', to: '/app/inicio', icon: 'home' },
      {
        label: 'Minha agenda',
        shortLabel: 'Agenda',
        to: '/app/agenda',
        icon: 'calendar',
      },
      { label: 'Pacientes', to: '/app/pacientes', icon: 'patients' },
      { label: 'Orçamentos', to: '/app/orcamentos', icon: 'funnel' },
      {
        label: 'Meus números',
        shortLabel: 'Números',
        to: '/app/meus-numeros',
        icon: 'chart',
      },
    ],
    bar: ['Início', 'Minha agenda', 'Pacientes', 'Orçamentos', 'Meus números'],
  },
  superAdmin: {
    ...PLATFORM_COMMON,
    home: '/plataforma/visao-geral',
    entries: [
      {
        label: 'Visão geral',
        to: '/plataforma/visao-geral',
        icon: 'dashboard',
      },
      { label: 'Clínicas', to: '/plataforma/clinicas', icon: 'building' },
      {
        label: 'Clínicas em risco',
        to: '/plataforma/clinicas-em-risco',
        icon: 'pulse',
      },
      {
        label: 'Financeiro',
        icon: 'wallet',
        children: [
          { label: 'Faturas', to: '/plataforma/faturas' },
          { label: 'Planos e preços', to: '/plataforma/planos' },
          { label: 'Cupons', to: '/plataforma/cupons' },
          { label: 'Indicações', to: '/plataforma/indicacoes' },
        ],
      },
      {
        label: 'Suporte',
        icon: 'headset',
        children: [
          { label: 'Chamados', to: '/plataforma/chamados' },
          { label: 'Central de ajuda', to: '/plataforma/central-de-ajuda' },
          { label: 'Modelos de resposta', to: '/plataforma/modelos' },
          { label: 'Horário e prazos', to: '/plataforma/horario-e-prazos' },
        ],
      },
      {
        label: 'Plataforma',
        icon: 'server',
        children: [
          { label: 'Avisos', to: '/plataforma/avisos' },
          { label: 'Manutenção', to: '/plataforma/manutencao' },
          { label: 'Saúde do sistema', to: '/plataforma/saude' },
          { label: 'Auditoria', to: '/plataforma/auditoria' },
          { label: 'Equipe', to: '/plataforma/equipe' },
          { label: 'Documentos', to: '/plataforma/documentos' },
        ],
      },
      {
        label: 'Clínica de demonstração',
        to: '/plataforma/demonstracao',
        icon: 'screen',
      },
    ],
    bar: ['Visão geral', 'Clínicas', 'Financeiro', 'Suporte'],
  },
  supportAgent: {
    ...PLATFORM_COMMON,
    home: '/plataforma/chamados',
    entries: [
      { label: 'Chamados', to: '/plataforma/chamados', icon: 'message' },
      { label: 'Clínicas', to: '/plataforma/clinicas', icon: 'building' },
      {
        label: 'Clínicas em risco',
        shortLabel: 'Em risco',
        to: '/plataforma/clinicas-em-risco',
        icon: 'pulse',
      },
      {
        label: 'Central de ajuda',
        shortLabel: 'Ajuda',
        to: '/plataforma/central-de-ajuda',
        icon: 'book',
      },
      {
        label: 'Modelos de resposta',
        shortLabel: 'Modelos',
        to: '/plataforma/modelos',
        icon: 'document',
      },
    ],
    bar: [
      'Chamados',
      'Clínicas',
      'Clínicas em risco',
      'Central de ajuda',
      'Modelos de resposta',
    ],
  },
};

export function isPlatformProfile(profile: ProfileKey): boolean {
  return profile === 'superAdmin' || profile === 'supportAgent';
}

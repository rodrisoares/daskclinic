/**
 * A matriz de permissões da especificação (3.3): cada linha é uma chave, com
 * um nível por papel. Os ajustes por pessoa trocam o nível de uma chave, entre
 * os de `levels`.
 */

/**
 * O alcance de uma permissão, do menor para o maior:
 * - `NONE`: não pode;
 * - `VIEW`: só consulta;
 * - `ASK`: pede ao dono;
 * - `OWN`: só no que é da própria pessoa (agenda, pacientes, números);
 * - `LIMITED`: até o limite do dono, ou só a parte da recepção;
 * - `ALL`: sem restrição.
 */
export const PERMISSION_LEVELS = [
  'NONE',
  'VIEW',
  'ASK',
  'OWN',
  'LIMITED',
  'ALL',
] as const;
export type PermissionLevel = (typeof PERMISSION_LEVELS)[number];

/** Por que uma linha não muda para uma pessoa. */
export type FixedReason =
  'CLINICAL' | 'HOLDER' | 'OWNERS' | 'BUDGET_ORIGIN' | 'PROTOCOL_AUTHOR';

export interface RolePermission {
  level: PermissionLevel;
  /** Os níveis que o dono pode dar. Vazio numa linha fixa. */
  levels: readonly PermissionLevel[];
  fixed?: FixedReason;
}

export type PermissionGroup = 'AGENDA' | 'PATIENTS' | 'FINANCE' | 'MANAGEMENT';

export interface PermissionRow {
  group: PermissionGroup;
  label: string;
  /** O nível de um dono que não é o titular. */
  owner: PermissionLevel;
  /** O nível do titular, quando é maior que o dos outros donos. */
  holder?: PermissionLevel;
  /** O dono só pode com o "Eu também atendo" ligado. */
  ownerMustAttend?: true;
  reception: RolePermission;
  professional: RolePermission;
}

const can = (
  level: PermissionLevel,
  ...levels: PermissionLevel[]
): RolePermission => ({ level, levels });
const fixed = (
  level: PermissionLevel,
  reason: FixedReason,
): RolePermission => ({ level, levels: [], fixed: reason });

const YES = can('ALL', 'NONE', 'ALL');
const NO = can('NONE', 'NONE', 'ALL');
const OWN = can('OWN', 'NONE', 'OWN', 'ALL');

const row = (
  group: PermissionGroup,
  label: string,
  reception: RolePermission,
  professional: RolePermission,
  owner: Partial<
    Pick<PermissionRow, 'owner' | 'holder' | 'ownerMustAttend'>
  > = {},
): PermissionRow => ({
  group,
  label,
  owner: 'ALL',
  ...owner,
  reception,
  professional,
});

const ownersOnly = (label: string): PermissionRow =>
  row('MANAGEMENT', label, fixed('NONE', 'OWNERS'), fixed('NONE', 'OWNERS'));
const holderOnly = (label: string, owner: PermissionLevel): PermissionRow =>
  row('MANAGEMENT', label, fixed('NONE', 'HOLDER'), fixed('NONE', 'HOLDER'), {
    owner,
    holder: 'ALL',
  });

export const PERMISSIONS = {
  // Agenda
  'agenda.view': row('AGENDA', 'Ver a agenda', YES, can('OWN', 'OWN', 'ALL')),
  'agenda.schedule': row('AGENDA', 'Agendar, remarcar e cancelar', YES, OWN),
  'agenda.confirm': row('AGENDA', 'Confirmar a presença do paciente', YES, OWN),
  'agenda.block': row(
    'AGENDA',
    'Bloquear horários, de um profissional ou da clínica toda',
    YES,
    OWN,
  ),
  'agenda.opening-hours': row(
    'AGENDA',
    'Alterar o horário de funcionamento e os feriados',
    NO,
    NO,
  ),
  'agenda.overbook': row(
    'AGENDA',
    'Encaixe, horário fora da grade e agendamento sobre bloqueio',
    YES,
    NO,
  ),
  'agenda.reassign': row(
    'AGENDA',
    'Passar agendamentos de profissional desativado para outro',
    YES,
    NO,
  ),
  'agenda.change-room': row(
    'AGENDA',
    'Trocar a sala de um agendamento',
    YES,
    OWN,
  ),
  'agenda.waitlist': row(
    'AGENDA',
    'Adicionar à lista de espera e trabalhar a lista',
    YES,
    OWN,
  ),
  'agenda.online-requests': row(
    'AGENDA',
    'Aprovar ou recusar solicitações online',
    YES,
    NO,
  ),
  'agenda.attendance': row('AGENDA', 'Marcar chegada e falta', YES, NO),
  'agenda.no-show-fee': row(
    'AGENDA',
    'Lançar a taxa de falta ao marcar a falta',
    YES,
    NO,
  ),
  'agenda.waive-no-show-fee': row(
    'AGENDA',
    'Dispensar a taxa de falta',
    NO,
    NO,
  ),
  'agenda.clear-no-show-tag': row(
    'AGENDA',
    'Tirar a etiqueta "Faltosa", com motivo',
    YES,
    NO,
  ),
  'agenda.aftercare': row(
    'AGENDA',
    'Trabalhar a fila de pós-atendimento',
    YES,
    OWN,
  ),
  'agenda.attend': row(
    'AGENDA',
    'Iniciar e finalizar atendimento',
    fixed('NONE', 'CLINICAL'),
    fixed('OWN', 'CLINICAL'),
    { owner: 'OWN', ownerMustAttend: true },
  ),

  // Pacientes e ficha
  'patients.edit': row(
    'PATIENTS',
    'Cadastrar e editar dados do paciente',
    YES,
    can('VIEW', 'VIEW', 'ALL'),
  ),
  'patients.view-record': row(
    'PATIENTS',
    'Ver ficha, fotos e termos',
    fixed('NONE', 'CLINICAL'),
    fixed('OWN', 'CLINICAL'),
  ),
  'patients.write-record': row(
    'PATIENTS',
    'Escrever evolução, enviar fotos e colher assinatura',
    fixed('NONE', 'CLINICAL'),
    fixed('ALL', 'CLINICAL'),
    { ownerMustAttend: true },
  ),
  'patients.edit-evolution': row(
    'PATIENTS',
    'Editar uma evolução salva (com histórico)',
    fixed('NONE', 'CLINICAL'),
    fixed('OWN', 'CLINICAL'),
    { owner: 'OWN' },
  ),
  'patients.before-after': row(
    'PATIENTS',
    'Montar o antes e depois para divulgação',
    fixed('NONE', 'CLINICAL'),
    fixed('OWN', 'CLINICAL'),
  ),
  'patients.patient-mode': row(
    'PATIENTS',
    'Entregar o aparelho no modo paciente, para termos e ficha de saúde',
    can('LIMITED', 'NONE', 'LIMITED'),
    YES,
  ),
  'patients.documents': row(
    'PATIENTS',
    'Emitir a declaração de comparecimento e as orientações em PDF',
    YES,
    OWN,
  ),
  'patients.promotions-opt-out': row(
    'PATIENTS',
    'Marcar e desmarcar "Não quer receber promoções"',
    YES,
    NO,
  ),
  'patients.export': row(
    'PATIENTS',
    'Exportar os dados de um paciente (LGPD)',
    fixed('NONE', 'CLINICAL'),
    fixed('NONE', 'CLINICAL'),
  ),
  'patients.anonymize': row(
    'PATIENTS',
    'Anonimizar um paciente (LGPD)',
    NO,
    NO,
  ),
  'patients.deactivate': row(
    'PATIENTS',
    'Desativar e reativar um paciente',
    YES,
    NO,
  ),
  'patients.merge': row(
    'PATIENTS',
    'Juntar cadastros duplicados e desfazer a junção em até 7 dias',
    NO,
    NO,
  ),
  'patients.import': row(
    'PATIENTS',
    'Importar planilhas e lançar pacote trazido de outro sistema',
    NO,
    NO,
  ),

  // Financeiro e vendas
  'finance.charge': row('FINANCE', 'Cobrar e registrar recebimento', YES, NO),
  'finance.discount': row(
    'FINANCE',
    'Dar desconto',
    can('LIMITED', 'NONE', 'LIMITED', 'ALL'),
    can('NONE', 'NONE', 'LIMITED', 'ALL'),
  ),
  'finance.refund': row('FINANCE', 'Estornar recebimento', YES, NO),
  'finance.cash-register': row('FINANCE', 'Abrir e fechar o caixa', YES, NO),
  'finance.sell-package': row('FINANCE', 'Vender pacote', YES, NO),
  'finance.change-package': row(
    'FINANCE',
    'Prorrogar e cancelar pacote',
    can('ASK', 'NONE', 'ASK', 'ALL'),
    can('NONE', 'NONE', 'ASK', 'ALL'),
  ),
  'finance.sell-gift-card': row(
    'FINANCE',
    'Vender vale-presente e estornar o que não foi usado',
    YES,
    NO,
  ),
  'finance.extend-gift-card': row('FINANCE', 'Prorrogar vale-presente', NO, NO),
  'finance.create-budget': row(
    'FINANCE',
    'Criar orçamento a partir da avaliação',
    fixed('NONE', 'BUDGET_ORIGIN'),
    YES,
  ),
  'finance.follow-budgets': row(
    'FINANCE',
    'Acompanhar orçamentos e trabalhar as listas de contato',
    can('LIMITED', 'NONE', 'LIMITED'),
    OWN,
  ),
  'finance.payables': row('FINANCE', 'Contas a pagar e fluxo de caixa', NO, NO),
  'finance.commissions': row('FINANCE', 'Comissões', NO, OWN),
  'finance.view-amounts': row(
    'FINANCE',
    'Ver valores',
    can('LIMITED', 'LIMITED', 'ALL'),
    OWN,
  ),
  'finance.reports': row('FINANCE', 'Relatórios', NO, OWN),
  'finance.export-reports': row(
    'FINANCE',
    'Exportar relatórios (CSV e PDF)',
    NO,
    OWN,
  ),
  'finance.stock': row('FINANCE', 'Estoque: entradas e ajustes', NO, NO),

  // Gestão da clínica
  'clinic.settings': row('MANAGEMENT', 'Configurações da clínica', NO, NO),
  'clinic.professional-profile': row(
    'MANAGEMENT',
    'Editar o perfil profissional e a grade de horários',
    NO,
    OWN,
  ),
  'clinic.own-protocol': row(
    'MANAGEMENT',
    'Escrever a versão própria do protocolo de um serviço',
    fixed('NONE', 'PROTOCOL_AUTHOR'),
    can('OWN', 'NONE', 'OWN'),
  ),
  'clinic.users': {
    ...ownersOnly(
      'Usuários: convidar, criar, editar os dados, mudar papel, desativar',
    ),
    // Criar e mudar donos é só do titular.
    owner: 'LIMITED',
    holder: 'ALL',
  },
  'clinic.reset-two-factor': {
    ...ownersOnly('Desligar o 2FA de alguém da equipe que perdeu o acesso'),
    owner: 'LIMITED',
  },
  'clinic.require-two-factor': ownersOnly('Exigir o 2FA da equipe, por papel'),
  'clinic.permissions': ownersOnly(
    'Ajustar as permissões de recepção e profissionais',
  ),
  'clinic.goals': row(
    'MANAGEMENT',
    'Definir as metas do mês',
    NO,
    can('VIEW', 'VIEW', 'ALL'),
  ),
  'clinic.audit': row('MANAGEMENT', 'Ver a auditoria', NO, NO),
  'clinic.subscription': holderOnly(
    'Meu plano (assinatura, faturas, ciclo, dados de cobrança, cancelamento)',
    'VIEW',
  ),
  'clinic.seats': holderOnly('Mudar a quantidade de vagas', 'ASK'),
  'clinic.photo-storage': {
    ...ownersOnly('Contratar espaço extra para fotos'),
    // Tirar blocos é só do titular.
    owner: 'LIMITED',
    holder: 'ALL',
  },
  'clinic.transfer-ownership': holderOnly('Transferir a titularidade', 'NONE'),
  'clinic.support-tickets': {
    ...row(
      'MANAGEMENT',
      'Ver os chamados de suporte da equipe (só leitura)',
      can('NONE', 'NONE', 'VIEW'),
      can('NONE', 'NONE', 'VIEW'),
    ),
    owner: 'VIEW',
  },
} as const satisfies Record<string, PermissionRow>;

export type PermissionKey = keyof typeof PERMISSIONS;
export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

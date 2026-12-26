/**
 * As ações da auditoria e a categoria de cada uma, que é o filtro da tela. A
 * chave fica gravada para sempre: uma ação nova entra aqui, e uma chave usada
 * não muda de nome.
 */
export const AUDIT_ACTIONS = {
  /** A pessoa abriu a clínica, ou entrou no painel da plataforma. */
  'access.signed_in': 'access',
  /** Cinco senhas erradas: 30 minutos sem entrar. */
  'access.password_locked': 'access',
  /** Dez códigos errados do 2FA, com a senha certa. */
  'access.code_locked': 'access',
  /** A pessoa encerrou outros aparelhos. */
  'access.sessions_ended': 'access',
  /** Cinco erros ao confirmar com a senha, dentro do sistema. */
  'access.confirmation_failed': 'access',
  /** Um token de renovação já trocado apareceu de novo: sinal de cópia. */
  'access.token_reused': 'access',
  /** O "não fui eu": todas as sessões encerradas e a senha bloqueada. */
  'access.not_recognized': 'access',
  /** Nome ou celular. `details.fields` diz qual, sem os valores. */
  'account.profile_updated': 'access',
  'account.photo_updated': 'access',
  'account.photo_removed': 'access',
  'account.email_changed': 'access',
  /** O "não fui eu" da troca de e-mail: voltou o antigo. */
  'account.email_restored': 'access',
  /** A pessoa não reconheceu a troca que a clínica pediu. */
  'account.email_change_refused': 'access',
  'account.password_changed': 'access',
  'account.password_reset': 'access',
  'account.two_factor_enabled': 'access',
  'account.two_factor_disabled': 'access',
  'account.recovery_codes_renewed': 'access',
  'account.recovery_code_used': 'access',
  /** `details`: o documento e a versão. */
  'legal.accepted': 'access',
  /** Os convites. `details.role`: o papel. */
  'team.invited': 'access',
  'team.invite_resent': 'access',
  'team.invite_updated': 'access',
  'team.invite_canceled': 'access',
  'team.invite_declined': 'access',
  /** "Pedir um convite novo", num convite vencido. */
  'team.invite_requested': 'access',
  /** Aceitou o convite. */
  'team.joined': 'access',
  /** Criada com senha temporária. */
  'team.member_created': 'access',
  'team.temp_password_set': 'access',
  /** `details.fields`: nome ou celular, sem os valores. */
  'team.member_updated': 'access',
  'team.email_change_requested': 'access',
  'team.email_change_canceled': 'access',
  /** `details`: `from` e `to`. */
  'team.role_changed': 'access',
  'team.member_deactivated': 'access',
  'team.member_reactivated': 'access',
  /** O "Eu também atendo". `details.alsoAttends`. */
  'team.attendance_changed': 'access',
  /** Desligado por outra pessoa, para quem perdeu o acesso. */
  'team.two_factor_disabled': 'access',
  /** A exigência do 2FA. `details.role`: o papel. */
  'team.two_factor_required': 'access',
  'team.two_factor_optional': 'access',
  /** O pedido de titularidade. `details.toUserId`: quem o recebe. */
  'ownership.requested': 'access',
  /** `details.automatic`: quem ia receber saiu ou deixou de ser dono. */
  'ownership.canceled': 'access',
  'ownership.declined': 'access',
  'ownership.accepted': 'access',
  /** `details`: `from` e `to`. */
  'clinic.seats_changed': 'clinic',
  /** O teste ou a tolerância acabou sem pagamento. `details.because`. */
  'clinic.read_only': 'clinic',
  /**
   * `details`: as vagas e, no cadastro pelo site, o fim do teste.
   * `byPlatform`: criada pelo super admin.
   */
  'clinic.created': 'clinic',
  /** Quem vai ser titular aceitou o convite. `details.trialEndsAt`. */
  'clinic.trial_started': 'clinic',
  /** O convite de quem vai ser titular, pelo super admin. */
  'clinic.holder_invite_resent': 'clinic',
  /** `details.fields`: nome ou e-mail, sem os valores. */
  'clinic.holder_invite_updated': 'clinic',
  /** `details.kind`: fraude, abuso ou ordem judicial. */
  'clinic.blocked': 'clinic',
  'clinic.unblocked': 'clinic',
  /** `details`: `from` e `to`. */
  'clinic.trial_extended': 'clinic',
  /** `details`: as tabelas e os valores por mês, de antes e de agora. */
  'clinic.price_changed': 'clinic',
  /** As configurações. O antes e o depois ficam em `changes`. */
  'clinic.profile_changed': 'clinic',
  'clinic.logo_changed': 'clinic',
  'clinic.logo_removed': 'clinic',
  'clinic.hours_changed': 'clinic',
  'clinic.parameters_changed': 'clinic',
  /** O catálogo. `details.name`: o serviço. O resto fica em `changes`. */
  'service.created': 'clinic',
  'service.changed': 'clinic',
  'service.deactivated': 'clinic',
  'service.reactivated': 'clinic',
  /** O protocolo da clínica: os textos dos passos, em ordem. */
  'service.protocol_changed': 'clinic',
  'service.categories_renamed': 'clinic',
  /** Quem atende. `details.name`: o nome de exibição. O resto em `changes`. */
  'professional.changed': 'clinic',
  'professional.schedule_changed': 'clinic',
  'professional.photo_changed': 'clinic',
  'professional.photo_removed': 'clinic',
  /** A versão própria do protocolo. `details.service`: o serviço. */
  'professional.protocol_written': 'clinic',
  'professional.protocol_changed': 'clinic',
  'professional.protocol_removed': 'clinic',
  /**
   * O cadastro de um paciente, sempre com o `patientId`. Os dados pessoais ficam
   * só no `personalChanges`. `details.because`: o cadastro do responsável mudou.
   */
  'patient.created': 'patients',
  'patient.changed': 'patients',
  'patient.deactivated': 'patients',
  'patient.reactivated': 'patients',
  /** "Não quer receber promoções". `details.via`: como a pessoa pediu. */
  'patient.promotions_opted_out': 'patients',
  'patient.promotions_opted_in': 'patients',
  /** As etiquetas. `details.name`, e quantos `patients` a tinham ao apagar. */
  'patient_tag.created': 'patients',
  'patient_tag.renamed': 'patients',
  'patient_tag.deleted': 'patients',
  /** O acesso de suporte. O motivo fica no próprio acesso e na plataforma. */
  'support.started': 'support',
  /** Passou a ver como outra pessoa. */
  'support.switched': 'support',
  /** Liberou as alterações por 5 minutos, ou voltou para só leitura. */
  'support.unlocked': 'support',
  'support.locked': 'support',
  'support.renewed': 'support',
  /** `details`: `because` e se as alterações foram liberadas. */
  'support.ended': 'support',
  /** Uma tabela de preços nova, com as datas dela. */
  'prices.scheduled': 'platform',
  'prices.canceled': 'platform',
  /** `details`: o documento e a versão. */
  'legal.version_published': 'platform',
  /** Editada antes de começar a valer. */
  'legal.version_updated': 'platform',
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

import { momentText } from '@/lib/notifications/notification-times';
import { inClinic, joinNames, theClinic } from '@/lib/session/person';
import type { ClinicRole, SessionView } from '@/lib/session/session-api';
import type { TeamPerson } from './people';
import type { TwoFactorRequirement } from './team-api';

/** "Exigir o 2FA para a recepção?" */
export const ROLE_GROUP: Record<ClinicRole, string> = {
  OWNER: 'os donos',
  RECEPTION: 'a recepção',
  PROFESSIONAL: 'os profissionais',
};
/** "Quem é da recepção passa a precisar do 2FA". */
const WHO: Record<ClinicRole, string> = {
  OWNER: 'Quem é dono(a)',
  RECEPTION: 'Quem é da recepção',
  PROFESSIONAL: 'Quem é profissional',
};

export const requirementOf = (
  requirements: TwoFactorRequirement[],
  role: ClinicRole,
) => requirements.find((item) => item.role === role);

/** Precisa do 2FA para entrar e ainda não tem. */
export const lacksRequired = (
  { situation, role, member }: TeamPerson,
  requirements: TwoFactorRequirement[],
): boolean =>
  situation === 'active' &&
  !member?.twoFactorEnabled &&
  requirementOf(requirements, role) !== undefined;

/** "Exigido desde hoje, 08:15, por Ana Lima" */
export const sinceBy = (
  { since, byName }: TwoFactorRequirement,
  now: number,
  timeZone: string,
) => `Exigido desde ${momentText(since, now, timeZone)}, por ${byName}`;

/** O cartão "Com 2FA": para quem é exigido e quantas pessoas faltam. */
export function requiredSummary(
  people: TeamPerson[],
  requirements: TwoFactorRequirement[],
): string {
  if (requirements.length === 0) return 'opcional; recomendado para donos';
  const missing = people.filter((person) =>
    lacksRequired(person, requirements),
  ).length;
  const groups = (['OWNER', 'RECEPTION', 'PROFESSIONAL'] as const)
    .filter((role) => requirementOf(requirements, role))
    .map((role) => ROLE_GROUP[role]);
  const lack =
    missing === 0
      ? ''
      : missing === 1
        ? '; falta 1 pessoa'
        : `; faltam ${missing} pessoas`;
  return `exigido para ${joinNames(groups)}${lack}`;
}

/** Os textos da janela que liga ou desliga a exigência de um papel. */
export function requireTexts(
  role: ClinicRole,
  turningOn: boolean,
  missing: string[],
  clinicName: string,
) {
  const group = ROLE_GROUP[role];
  const names = joinNames(missing);
  const one = missing.length === 1;
  if (!turningOn) {
    return {
      title: `Deixar de exigir o 2FA para ${group}?`,
      intro: `O 2FA deixa de ser obrigatório para ${group}. Ele continua recomendado para quem vê os dados das pacientes.`,
      steps: ['O que muda', 'Confirmar com a senha'],
      effects: [
        'Quem já tem continua com o 2FA ligado e pode desligar em Meu perfil, se nenhuma outra clínica exigir.',
        ...(names
          ? [
              `${names} não ${one ? 'precisa' : 'precisam'} mais configurar no próximo login.`,
            ]
          : []),
      ],
      summary: `Você vai deixar de exigir o 2FA para ${group}.`,
      confirm: 'Deixar de exigir',
      done: `O 2FA deixou de ser exigido para ${group}. A mudança foi para a auditoria.`,
    };
  }
  const setup = names
    ? ` ${names} ${one ? 'configura' : 'configuram'} no próximo login.`
    : '';
  return {
    title: `Exigir o 2FA para ${group}?`,
    intro: `${WHO[role]} passa a precisar do 2FA para entrar ${inClinic(clinicName)}.`,
    steps: ['Quem precisa configurar', 'Confirmar com a senha'],
    effects: [
      'Depois da senha, a tela “A clínica exige o 2FA” leva à configuração. Só entra quem concluir.',
      'Quem está com o sistema aberto continua até reabrir a página ou entrar de novo.',
      'O 2FA é da conta: passa a valer em todas as clínicas da pessoa.',
      'Enquanto a exigência estiver ligada, ninguém desse papel consegue desligar o próprio 2FA em Meu perfil.',
    ],
    summary: `Você vai exigir o 2FA para ${group}.${setup}`,
    confirm: 'Exigir o 2FA',
    done: `Pronto: o 2FA agora é exigido para ${group}.${setup} A mudança foi para a auditoria.`,
  };
}

/** As clínicas da pessoa que exigem o 2FA do papel dela. */
export const requiringClinics = (session: SessionView) =>
  session.clinics.filter((clinic) => clinic.twoFactorRequiredSince !== null);

/** Por que não dá para desligar o próprio 2FA. */
export const mandatoryText = (names: string[]) =>
  names.length === 1
    ? `${theClinic(names[0])} exige a verificação em duas etapas. Enquanto exigir, não dá para desligar.`
    : `${joinNames(names)} exigem a verificação em duas etapas. Enquanto exigirem, não dá para desligar.`;

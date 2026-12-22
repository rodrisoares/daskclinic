import type { IconName } from '@/components/icon';
import type { SessionView } from '@/lib/session/session-api';

export type ProfileSectionId =
  | 'dados-pessoais'
  | 'senha'
  | 'verificacao'
  | 'sessoes'
  | 'permissoes'
  | 'tema'
  | 'avisos'
  | 'notificacoes'
  | 'perfil-profissional'
  | 'grade'
  | 'protocolos'
  | 'agenda-no-celular';

export interface ProfileSection {
  /** O fim do endereço: `/app/meu-perfil/senha`. */
  id: ProfileSectionId;
  label: string;
  icon: IconName;
  /** Ainda não está pronta. */
  soon?: boolean;
}

export interface ProfileSectionGroup {
  label: string;
  sections: ProfileSection[];
}

const PERMISSIONS: ProfileSection = {
  id: 'permissoes',
  label: 'O que eu posso fazer',
  icon: 'checklist',
  soon: true,
};

const ATTENDING: ProfileSectionGroup = {
  label: 'Atendimento',
  sections: [
    {
      id: 'perfil-profissional',
      label: 'Perfil profissional',
      icon: 'briefcase',
      soon: true,
    },
    { id: 'grade', label: 'Grade de horários', icon: 'calendar', soon: true },
    { id: 'protocolos', label: 'Protocolos', icon: 'clipboard', soon: true },
    {
      id: 'agenda-no-celular',
      label: 'Agenda no celular',
      icon: 'phoneCalendar',
      soon: true,
    },
  ],
};

/** As seções do "Meu perfil" de quem está no sistema, pelo papel na clínica aberta. */
export function profileSections({
  user,
  clinics,
  activeClinicId,
}: SessionView): ProfileSectionGroup[] {
  const clinic = user.platformRole
    ? undefined
    : clinics.find(({ id }) => id === activeClinicId);
  const hasLimits = clinic !== undefined && clinic.role !== 'OWNER';
  const attends =
    clinic !== undefined &&
    (clinic.role === 'PROFESSIONAL' || clinic.alsoAttends);

  return [
    {
      label: 'Sua conta',
      sections: [
        { id: 'dados-pessoais', label: 'Dados pessoais', icon: 'person' },
        { id: 'senha', label: 'Senha', icon: 'key' },
        {
          id: 'verificacao',
          label: 'Verificação em duas etapas',
          icon: 'shieldCheck',
        },
        { id: 'sessoes', label: 'Sessões e aparelhos', icon: 'monitor' },
        ...(hasLimits ? [PERMISSIONS] : []),
      ],
    },
    {
      label: 'Preferências',
      sections: [
        { id: 'tema', label: 'Tema', icon: 'moon' },
        { id: 'avisos', label: 'Avisos', icon: 'bell', soon: true },
        {
          id: 'notificacoes',
          label: 'Notificações no aparelho',
          icon: 'phone',
          soon: true,
        },
      ],
    },
    ...(attends ? [ATTENDING] : []),
  ];
}

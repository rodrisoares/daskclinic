import { useEffect, useRef } from 'react';
import type { ComponentType } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { profileSections } from '@/lib/navigation/profile-sections';
import type {
  ProfileSection,
  ProfileSectionId,
} from '@/lib/navigation/profile-sections';
import { useMyProfessional } from '@/lib/professionals/use-professionals';
import { inClinic, ofClinic, roleOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { Person } from '@/lib/session/session';
import type { SessionView } from '@/lib/session/session-api';
import { useIsSupport } from '@/lib/support/use-support';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { PasswordSection } from './password-section';
import { PersonalDataSection } from './personal-data-section';
import { ProfileNav } from './profile-nav';
import type { ProfileLinkState } from './profile-nav';
import { ProfessionalSection } from './professional-section';
import { ProtocolsSection } from './protocols-section';
import { ScheduleSection } from './schedule-section';
import { SectionCard } from './section-card';
import { SessionsSection } from './sessions-section';
import { ThemeSection } from './theme-section';
import { TwoFactorSection } from './two-factor-section';

const READY: Partial<Record<ProfileSectionId, ComponentType>> = {
  'dados-pessoais': PersonalDataSection,
  senha: PasswordSection,
  verificacao: TwoFactorSection,
  sessoes: SessionsSection,
  tema: ThemeSection,
  'perfil-profissional': ProfessionalSection,
  grade: ScheduleSection,
  protocolos: ProtocolsSection,
};

/** "Recepção da Clínica Modelo", embaixo do título. */
function placeOf(
  { clinics, activeClinicId }: SessionView,
  person: Person,
): string {
  const clinic = clinics.find(({ id }) => id === activeClinicId);
  // A equipe da plataforma não tem clínica.
  if (!clinic) return person.accountLine;
  const where = clinic.role === 'PROFESSIONAL' ? inClinic : ofClinic;
  return [
    `${roleOf(clinic)} ${where(clinic.name)}`,
    ...(clinic.alsoAttends ? ['também atende'] : []),
  ].join(' · ');
}

/** A conta é da pessoa vista: o suporte não a abre. */
const CLOSED_IN_SUPPORT = new Set<ProfileSectionId>([
  'dados-pessoais',
  'senha',
  'verificacao',
  'sessoes',
]);

function Section({ section }: { section: ProfileSection }) {
  const isSupport = useIsSupport();
  if (isSupport && CLOSED_IN_SUPPORT.has(section.id)) {
    return (
      <SectionCard title={section.label}>
        <p className="flex items-start gap-2 text-sm leading-normal text-subtle">
          <Icon name="lock" size={16} strokeWidth={2} className="mt-0.5" />
          Fechado no suporte. A conta é da pessoa que você está vendo, e isto
          não abre nem com as alterações liberadas.
        </p>
      </SectionCard>
    );
  }
  const Ready = READY[section.id];
  if (Ready) return <Ready />;
  return (
    <SectionCard title={section.label}>
      <p className="text-sm text-subtle">Esta parte ainda não está pronta.</p>
    </SectionCard>
  );
}

/**
 * "Meu perfil", com uma seção por endereço. No celular, a lista de seções é uma
 * tela, e cada seção é outra.
 */
export function ProfilePage() {
  const { session, person } = useSession();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { section: id } = useParams();
  const attends = session
    ? profileSections(session)
        .flatMap(({ sections }) => sections)
        .some((section) => section.id === 'protocolos')
    : false;
  const mine = useMyProfessional(attends);
  const location = useLocation();
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement>(null);
  const { fromList = false } = (location.state ?? {}) as ProfileLinkState;

  // A lista pode estar rolada até o fim: a seção abre no começo dela.
  useEffect(() => {
    if (id && fromList) cardRef.current?.scrollIntoView({ block: 'start' });
  }, [id, fromList]);

  if (!session || !person) return null;
  const root = PROFILE_MENUS[person.profile].profile;
  const groups = profileSections(session);
  const sections = groups.flatMap((group) => group.sections);
  const current = sections.find((section) => section.id === id);

  // Uma seção que não existe, ou que não é do papel nesta clínica.
  if (id && !current) return <PlaceholderPage />;
  if (!current && isDesktop) {
    return <Navigate to={`${root}/${sections[0].id}`} replace />;
  }

  const intro = (
    <p className="text-sm text-nav-text">
      {session.user.name} · {placeOf(session, person)}
    </p>
  );
  const nav = (
    <ProfileNav
      root={root}
      groups={groups}
      current={current}
      twoFactorEnabled={session.twoFactorEnabled}
      outdatedProtocol={
        mine.data?.protocols.some(({ own }) => own?.isOutdated) ?? false
      }
      mobile={!isDesktop}
    />
  );

  if (!current) {
    return (
      <div className="flex min-w-0 flex-col gap-3">
        {intro}
        {nav}
      </div>
    );
  }

  return (
    <div className="@container flex min-w-0 flex-col gap-3 md:gap-4">
      {isDesktop ? (
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-2xl leading-tight font-semibold">
            Meu perfil
          </h1>
          {intro}
        </div>
      ) : (
        <Button
          variant="link"
          className="self-start"
          onClick={() =>
            // Vindo da lista, volta a ela, sem deixar a seção no Voltar.
            void (fromList ? navigate(-1) : navigate(root, { replace: true }))
          }
        >
          <Icon name="arrowLeft" size={16} strokeWidth={2} />
          Voltar às seções
        </Button>
      )}
      <div className="flex min-w-0 flex-col gap-5 @min-[730px]:flex-row @min-[730px]:items-start">
        {isDesktop && nav}
        <div
          ref={cardRef}
          className="min-w-0 flex-1 scroll-mt-28 rounded-2xl border border-surface-border bg-surface px-4 py-4 md:px-[26px] md:py-[22px]"
        >
          <Section key={current.id} section={current} />
        </div>
      </div>
    </div>
  );
}

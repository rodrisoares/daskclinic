import { useId } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ProfessionalAvatar } from '@/components/professionals/professional-avatar';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { formatMoney } from '@/lib/format/format';
import { PLAN_PATH } from '@/lib/navigation/profile-menus';
import { professionalPath } from '@/lib/professionals/paths';
import {
  professionalRole,
  shortName,
} from '@/lib/professionals/professional-texts';
import type {
  Professional,
  ProfessionalsView,
} from '@/lib/professionals/professionals-api';
import { scheduleText } from '@/lib/professionals/schedule';
import { useProfessionals } from '@/lib/professionals/use-professionals';
import { colorName, countText } from '@/lib/services/service-texts';
import { initialsOf, joinNames } from '@/lib/session/person';
import { HIDDEN_PRICES_TEXT } from '@/lib/support/support-texts';
import { attends, peopleOf, shortDay } from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import type { TeamView } from '@/lib/team/team-api';
import { useTeam } from '@/lib/team/use-team';
import { cn } from '@/lib/utils';

const TEAM_PATH = '/app/administracao/usuarios';

const SeatTag = ({ children }: { children: ReactNode }) => (
  <StatusTag className="border border-info-soft-border bg-surface px-2 py-px text-info-text">
    {children}
  </StatusTag>
);

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-subtle">{label}</dt>
    <dd className="min-w-0 wrap-anywhere">{children}</dd>
  </>
);

function ProfessionalCard({
  professional,
  services,
}: {
  professional: Professional;
  services: ProfessionalsView['services'];
}) {
  const id = useId();
  const { displayName, specialty, color, council, serviceIds } = professional;
  const names = services
    .filter((service) => service.isActive && serviceIds.includes(service.id))
    .map(({ name }) => name);
  return (
    <article
      aria-labelledby={id}
      style={{ borderTopColor: color }}
      className="flex min-w-0 flex-1 flex-col gap-3 rounded-[14px] border border-t-[5px] border-surface-border bg-surface px-4 py-4 md:px-[18px]"
    >
      <div className="flex items-center gap-3">
        <ProfessionalAvatar
          professional={professional}
          className="size-12 font-heading text-base"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2
            id={id}
            className="font-heading text-[17px] leading-[1.3] font-semibold wrap-anywhere"
          >
            {displayName}
          </h2>
          {specialty && (
            <span className="text-[13px] wrap-anywhere text-subtle">
              {specialty}
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <StatusTag
          className={
            professional.role === 'OWNER'
              ? 'bg-pro-rosa-block text-pro-rosa-text'
              : 'bg-pro-azul-block text-pro-azul-text'
          }
        >
          {professionalRole(professional)}
        </StatusTag>
        <SeatTag>Ocupa vaga</SeatTag>
      </div>
      <dl className="grid grid-cols-[100px_minmax(0,1fr)] gap-x-2.5 gap-y-2 text-sm leading-[1.4]">
        <Row label="Cor na agenda">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              style={{ background: color }}
              className="size-3.5 flex-none rounded-full"
            />
            {colorName(color)}
          </span>
        </Row>
        <Row label="Atende">
          {/* Um horário não quebra no traço. */}
          {scheduleText(professional.week).replaceAll('–', '\u2060–\u2060')}
        </Row>
        <Row label="Serviços">
          {names.length === 0 ? (
            'Nenhum ainda'
          ) : (
            <>
              {countText(names.length, 'serviço', 'serviços')}
              <span className="block text-[13px] text-subtle">
                {joinNames(names)}
              </span>
            </>
          )}
        </Row>
        <Row label="Comissão">
          <span className="text-subtle">Em breve</span>
        </Row>
        <Row label="Link público">
          {professional.showOnline ? 'Aparece' : 'Não aparece'}
        </Row>
        <Row label="Registro">
          {council ??
            (professional.missingCouncil
              ? 'Não informado'
              : 'Não informado (opcional)')}
        </Row>
      </dl>
      {professional.missingCouncil && (
        <Notice tone="warning">
          Sem registro no conselho.{' '}
          {professional.isMe
            ? 'Complete em Meu perfil'
            : 'A pessoa completa em Meu perfil'}
          ; o registro sai nos termos assinados.
        </Notice>
      )}
      <Link
        to={professionalPath(professional.id)}
        className={cn(
          buttonStyles({ variant: 'secondary' }),
          'mt-auto h-auto min-h-11 py-1.5 text-center whitespace-normal md:min-h-10',
        )}
      >
        <span className="wrap-anywhere">
          Abrir o perfil de {shortName(displayName)}
        </span>
      </Link>
    </article>
  );
}

/** Quem foi convidado para atender ou teve o acesso desativado. */
function WithoutSchedule({
  people,
  timeZone,
}: {
  people: TeamPerson[];
  timeZone: string;
}) {
  if (people.length === 0) return null;
  return (
    <SectionCard
      icon="person"
      title="Sem agenda no momento"
      subtitle="O convite pendente já ocupa vaga; quem está com o acesso desativado, não."
    >
      <ul className="flex flex-col">
        {people.map(({ id, name, role, invite }) => {
          const until = invite && shortDay(invite.expiresAt, timeZone);
          return (
            <li
              key={id}
              className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-overlay-divider py-2.5"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-9 flex-none items-center justify-center rounded-full font-heading text-[13px] font-semibold',
                  invite
                    ? 'border border-dashed border-current bg-pro-lilas-block text-pro-lilas-text'
                    : 'bg-tag-neutral-bg text-tag-neutral-text',
                )}
              >
                {initialsOf(name)}
              </span>
              <span className="min-w-0 flex-1 basis-56 text-sm leading-[1.45] wrap-anywhere">
                <strong className="font-semibold">{name}</strong> ·{' '}
                {invite
                  ? `convite de ${role === 'OWNER' ? 'dono(a) que atende' : 'profissional'} enviado em ${shortDay(invite.sentAt, timeZone)}, vale até ${until}. Ganha agenda quando aceitar.`
                  : 'acesso desativado, não ocupa vaga.'}
              </span>
              {invite && <SeatTag>Ocupa vaga até {until}</SeatTag>}
              <Link
                to={TEAM_PATH}
                className={cn(
                  buttonStyles({ variant: 'secondary', size: 'sm' }),
                  'max-md:h-11',
                )}
              >
                {invite ? 'Ver convite' : 'Ver em Usuários'}
                <span className="sr-only"> de {name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

function Seats({
  team: { seats },
  professionals,
  invited,
}: {
  team: TeamView;
  professionals: Professional[];
  invited: TeamPerson[];
}) {
  const names = [
    ...professionals.map(({ displayName }) => shortName(displayName)),
    ...invited.map(({ name }) => `o convite de ${name}`),
  ];
  return (
    <SectionCard icon="patients" title="Vagas">
      <p className="flex items-baseline gap-2">
        <strong className="font-heading text-[28px] leading-tight font-semibold">
          {seats.used} de {seats.total}
        </strong>
        <span className="text-sm">
          {seats.total === 1 ? 'vaga' : 'vagas'} em uso
        </span>
      </p>
      <p className="text-sm leading-[1.45] text-label">
        {seats.monthlyCents === null
          ? HIDDEN_PRICES_TEXT
          : `${formatMoney(seats.monthlyCents)} por mês.`}
      </p>
      <p className="text-sm leading-[1.45] wrap-anywhere text-label">
        {names.length > 0 &&
          `${names.length === 1 ? 'Ocupa' : 'Ocupam'} vaga: ${joinNames(names)}. `}
        A recepção não ocupa vaga.
      </p>
      <Link
        to={PLAN_PATH}
        className="self-start text-sm font-medium text-link hover:underline max-md:py-2"
      >
        Mudar quantidade em Meu plano
      </Link>
    </SectionCard>
  );
}

const HowTo = () => (
  <SectionCard icon="info" title="Como alguém ganha agenda">
    <ol className="flex list-decimal flex-col gap-2 pl-[18px] text-sm leading-[1.45]">
      <li>
        A conta é criada em{' '}
        <Link to={TEAM_PATH} className="font-medium text-link hover:underline">
          Administração › Usuários
        </Link>
        , por convite ou com senha temporária, já com o papel de profissional.
        Todo profissional tem login e ocupa uma vaga; sem vaga livre, quem é
        titular aumenta a quantidade ali mesmo.
      </li>
      <li>
        Ao entrar, a pessoa aparece aqui. Você define os serviços, a comissão, a
        cor e se ela aparece no link.
      </li>
      <li>Ela completa a foto, o registro e a própria grade em Meu perfil.</li>
      <li>
        É dono(a) e também atende? Ligue &quot;Eu também atendo&quot; em
        Usuários; você passa a ocupar uma vaga.
      </li>
    </ol>
  </SectionCard>
);

const LAYOUT =
  'grid min-w-0 grid-cols-1 items-start gap-4 @min-[900px]:grid-cols-[minmax(0,1fr)_300px]';
const CARDS =
  'grid min-w-0 grid-cols-1 gap-3.5 @min-[620px]:grid-cols-2 @min-[1080px]:grid-cols-3';

function ProfessionalsList({
  view: { professionals, services },
  team,
  timeZone,
}: {
  view: ProfessionalsView;
  team: TeamView;
  timeZone: string;
}) {
  const people = peopleOf(team).filter(({ role, alsoAttends }) =>
    attends(role, alsoAttends),
  );
  const invited = people.filter(({ situation }) => situation === 'pending');
  const disabled = people.filter(({ situation }) => situation === 'disabled');
  return (
    <div className="@container min-w-0">
      <div className={LAYOUT}>
        <div className="flex min-w-0 flex-col gap-4">
          {professionals.length === 0 ? (
            <p className="rounded-[14px] border border-dashed border-input-border bg-surface px-4 py-6 text-center text-sm text-label">
              Ninguém tem agenda ainda.
            </p>
          ) : (
            <ul className={CARDS}>
              {professionals.map((professional) => (
                <li key={professional.id} className="flex min-w-0">
                  <ProfessionalCard
                    professional={professional}
                    services={services}
                  />
                </li>
              ))}
            </ul>
          )}
          <WithoutSchedule
            people={[...invited, ...disabled]}
            timeZone={timeZone}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Seats team={team} professionals={professionals} invited={invited} />
          <HowTo />
        </div>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="@container min-w-0">
      <LoadingLabel />
      <div className={LAYOUT}>
        <div className={CARDS}>
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-[560px] rounded-[14px]" />
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-[262px] rounded-[14px]" />
          <Skeleton className="h-[425px] rounded-[14px]" />
        </div>
      </div>
    </div>
  );
}

function OwnerProfessionalsPage({ timeZone }: { timeZone: string }) {
  const list = useProfessionals();
  const team = useTeam();
  const query = {
    data:
      list.data && team.data ? { view: list.data, team: team.data } : undefined,
    isError: list.isError || team.isError,
    error: list.error ?? team.error,
    isFetching: list.isFetching || team.isFetching,
    refetch: () => Promise.all([list.refetch(), team.refetch()]),
  };
  return (
    <SettingsPage
      title="Profissionais"
      description="Quem tem agenda na clínica. Aqui ficam os serviços, a comissão, a cor e o link de cada pessoa; o perfil e a grade, ela também edita em Meu perfil."
      query={query}
      skeleton={<Loading />}
    >
      {(data) => <ProfessionalsList {...data} timeZone={timeZone} />}
    </SettingsPage>
  );
}

/** Configurações › Profissionais: quem tem agenda na clínica aberta. */
export function ProfessionalsPage() {
  return (
    <OwnersOnly>
      {({ timezone }) => <OwnerProfessionalsPage timeZone={timezone} />}
    </OwnersOnly>
  );
}

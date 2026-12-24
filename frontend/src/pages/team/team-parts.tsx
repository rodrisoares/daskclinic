import {
  HIDDEN_PRICES_TEXT,
  SECRETS_CLOSED_TEXT,
} from '@/lib/support/support-texts';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { formatMoney } from '@/lib/format/format';
import { PLAN_PATH } from '@/lib/navigation/profile-menus';
import type { ClinicRole } from '@/lib/session/session-api';
import { lastAccessText, ROLE_IN_TEXT, shortDay } from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import type { TeamViewer } from '@/lib/team/person-actions';
import type { TeamSeats, TwoFactorRequirement } from '@/lib/team/team-api';
import {
  requiredSummary,
  requirementOf,
  sinceBy,
} from '@/lib/team/two-factor-rules';
import { cn } from '@/lib/utils';
import { PersonAvatar, PersonName } from './person-view';

/** Um cartão da tela, com o ícone, o título e a explicação. */
function Panel({
  icon,
  tone = 'info',
  title,
  tag,
  description,
  aside,
  children,
}: {
  icon: IconName;
  tone?: 'info' | 'warning';
  title: string;
  tag?: ReactNode;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
    >
      <div className="flex flex-wrap items-start gap-3">
        <span
          className={cn(
            'flex size-8 flex-none items-center justify-center rounded-lg',
            tone === 'info'
              ? 'bg-brand-soft text-brand-soft-text'
              : 'bg-tag-warning-bg text-tag-warning-text',
          )}
        >
          <Icon name={icon} strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-1 basis-60 flex-col gap-[3px]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2
              id={id}
              className="font-heading text-[17px] leading-[1.3] font-semibold"
            >
              {title}
            </h2>
            {tag}
          </div>
          {description && (
            <p className="text-[13px] leading-[1.45] text-subtle">
              {description}
            </p>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/** Os quatro números de cima. Sem os dados, o cinza ocupa o mesmo espaço. */
export function TeamSummary({
  seats,
  people,
  requirements = [],
  viewer,
}: {
  seats?: TeamSeats;
  people?: TeamPerson[];
  requirements?: TwoFactorRequirement[];
  viewer: TeamViewer;
}) {
  const count = (has: (person: TeamPerson) => boolean) =>
    people?.filter(has).length ?? 0;
  const active = count(({ situation }) => situation === 'active');
  const pending = count(({ situation }) => situation === 'pending');
  const expired = count(({ situation }) => situation === 'expired');
  const cards = [
    {
      label: 'Vagas',
      value: seats && `${seats.used} de ${seats.total} em uso`,
      detail:
        seats &&
        (seats.monthlyCents === null
          ? HIDDEN_PRICES_TEXT
          : `${formatMoney(seats.monthlyCents)} por mês`),
      link: viewer.isHolder ? 'Mudar em Meu plano' : 'Ver em Meu plano',
    },
    {
      label: 'Na equipe',
      value: people && String(active),
      detail:
        people &&
        `${active === 1 ? 'conta ativa' : 'contas ativas'}, com login individual`,
    },
    {
      label: 'Convites',
      value: people && String(pending + expired),
      detail:
        people &&
        `${plural(pending, 'pendente', 'pendentes')}, ${plural(expired, 'vencido', 'vencidos')}`,
    },
    {
      label: 'Com 2FA',
      value:
        people &&
        `${count(({ situation, member }) => situation === 'active' && member?.twoFactorEnabled === true)} de ${active}`,
      detail: people && requiredSummary(people, requirements),
    },
  ];
  return (
    <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 @min-[860px]:grid-cols-4">
      {cards.map(({ label, value, detail, link }) => (
        <div
          key={label}
          className="flex min-w-0 flex-col gap-1 rounded-[14px] border border-surface-border bg-surface px-4 py-3.5"
        >
          <dt className="text-[13px] text-subtle">{label}</dt>
          <dd className="font-heading text-[22px] leading-[1.35] font-semibold">
            {value ?? <Skeleton className="my-[5px] h-5 w-2/3" />}
          </dd>
          <dd className="text-[13px] leading-[1.4] text-label">
            {detail ?? <Skeleton className="my-0.5 w-4/5" />}
          </dd>
          {link && (
            <dd>
              <Link
                to={PLAN_PATH}
                className="text-[13px] font-medium text-link underline hover:no-underline max-md:inline-block max-md:py-1.5"
              >
                {link}
              </Link>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/** Quem pediu um convite novo. Some quando não há ninguém. */
export function TeamAttention({
  people,
  viewer,
  timeZone,
  running,
  onSend,
}: {
  people: TeamPerson[];
  viewer: TeamViewer;
  timeZone: string;
  running: string | null;
  onSend: (person: TeamPerson) => void;
}) {
  const asked = people.filter(
    ({ situation, invite }) =>
      situation === 'expired' && invite?.newInviteRequestedAt,
  );
  if (asked.length === 0) return null;
  return (
    <Panel icon="alert" tone="warning" title="Pede sua atenção">
      <ul className="flex flex-col">
        {asked.map((person) => (
          <li
            key={person.id}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-overlay-divider py-2.5"
          >
            <Icon
              name="mail"
              strokeWidth={2}
              className="text-warning-strong-text"
            />
            <span className="min-w-0 flex-1 basis-52 text-sm leading-[1.45] wrap-anywhere">
              <strong className="font-semibold">
                {person.name} pediu um convite novo.
              </strong>{' '}
              O convite{' '}
              {person.role === 'RECEPTION'
                ? 'de recepção'
                : `de ${ROLE_IN_TEXT[person.role]}`}{' '}
              venceu em {shortDay(person.invite?.expiresAt ?? '', timeZone)}.
            </span>
            <WriteButton
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              disabled={person.role === 'OWNER' && !viewer.isHolder}
              loading={running === `new-invite:${person.id}`}
              onClick={() => onSend(person)}
            >
              Enviar convite novo
              <span className="sr-only"> ({person.name})</span>
            </WriteButton>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

const REQUIRED_ROLES: { role: ClinicRole; label: string }[] = [
  { role: 'OWNER', label: 'Donos' },
  { role: 'PROFESSIONAL', label: 'Profissionais' },
  { role: 'RECEPTION', label: 'Recepção' },
];

/** Exigir o 2FA por papel. A chave abre a janela que confirma. */
export function RequireTwoFactor({
  people,
  now,
  timeZone,
  requirements,
  onChange,
}: {
  people: TeamPerson[];
  now: number;
  timeZone: string;
  requirements: TwoFactorRequirement[];
  onChange: (role: ClinicRole) => void;
}) {
  const active = people.filter(({ situation }) => situation === 'active');
  return (
    <Panel
      icon="shieldCheck"
      title="Exigir a verificação em duas etapas (2FA)"
      description="Escolha os papéis que precisam do 2FA para entrar. Por padrão, nenhum. Qualquer dono liga e desliga, com a própria senha, e a mudança vai para a auditoria."
      aside={
        <SoonLink className="self-center text-[13px] font-medium max-md:py-1.5">
          Ver as mudanças na auditoria
        </SoonLink>
      }
    >
      <ul className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
        {REQUIRED_ROLES.map(({ role, label }) => {
          const all = active.filter((person) => person.role === role);
          const missing = all.filter(({ member }) => !member?.twoFactorEnabled);
          const rule = requirementOf(requirements, role);
          return (
            <li
              key={role}
              className={cn(
                'flex min-w-0 flex-col gap-3 rounded-[14px] border p-4',
                rule
                  ? 'border-success-soft-border bg-success-soft'
                  : 'border-surface-border',
              )}
            >
              <div className="flex items-start gap-3">
                <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                  <h3 className="text-base font-semibold">{label}</h3>
                  <StatusTag tone={rule ? 'success' : 'neutral'}>
                    {rule ? 'Exigido' : 'Não exigido'}
                  </StatusTag>
                </div>
                <WriteSwitch
                  closedInSupport
                  closedText={SECRETS_CLOSED_TEXT}
                  on={rule !== undefined}
                  aria-label={`Exigir o 2FA: ${label}`}
                  onClick={() => onChange(role)}
                />
              </div>
              <p className="flex flex-col gap-0.5">
                <span className="flex items-baseline gap-1.5">
                  <strong className="font-heading text-xl font-semibold">
                    {all.length - missing.length} de {all.length}
                  </strong>
                  <span className="text-[13px] text-subtle">com 2FA</span>
                </span>
                <span
                  className={cn(
                    'text-xs leading-[1.4]',
                    rule ? 'text-success-text' : 'text-subtle',
                  )}
                >
                  {rule
                    ? sinceBy(rule, now, timeZone)
                    : 'Não exigido: o 2FA é opcional'}
                </span>
              </p>
              {missing.length > 0 && (
                <div className="mt-auto flex flex-col gap-1.5">
                  <span className="text-xs font-semibold tracking-[.04em] text-subtle uppercase">
                    Sem 2FA
                  </span>
                  <ul className="flex flex-col gap-1.5">
                    {missing.map((person) => (
                      <li
                        key={person.id}
                        className={cn(
                          'flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-2',
                          rule
                            ? 'border-warning-soft-border bg-warning-soft'
                            : 'border-surface-border',
                        )}
                      >
                        <PersonAvatar
                          person={person}
                          className="size-7 text-[11px]"
                        />
                        <span className="flex min-w-0 flex-1 basis-28 flex-col gap-px">
                          <span className="text-sm font-semibold wrap-anywhere">
                            <PersonName person={person} />
                          </span>
                          {rule ? (
                            <span className="text-xs leading-[1.35] text-warning-soft-text">
                              Configura no próximo login
                            </span>
                          ) : (
                            person.member && (
                              <span className="text-xs leading-[1.35] text-subtle">
                                {person.member.lastAccess &&
                                !person.member.tempPassword
                                  ? `Último acesso: ${lastAccessText(person.member, now, timeZone).split(' · ')[0].toLowerCase()}`
                                  : 'Ainda não entrou'}
                              </span>
                            )
                          )}
                        </span>
                        {rule && <StatusTag tone="warning">Exigido</StatusTag>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {missing.length === 0 && all.length > 0 && (
                <p className="mt-auto flex items-center gap-1.5 text-[13px] text-success-text">
                  <Icon name="check" size={16} strokeWidth={2} />
                  Todos têm o 2FA.
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-xs leading-[1.45] text-subtle">
        Quem entra por convite num papel exigido configura o 2FA já no primeiro
        acesso.
      </p>
    </Panel>
  );
}

/** O que muda para quem é dono sem ser titular, embaixo da tabela. */
export function NotHolderNote({ holderName }: TeamViewer) {
  return (
    <Notice>
      <strong className="font-semibold">
        Você é dono(a), mas não titular.
      </strong>{' '}
      Você convida, edita os dados, muda o papel, desativa e reativa a recepção
      e os profissionais. Mexer em donos é só com quem é titular
      {holderName && `, ${holderName}`}. O 2FA de um dono só o suporte desliga,
      depois de confirmar a identidade.
    </Notice>
  );
}

/** O "Eu também atendo" embaixo da tabela. Nos cartões, ele fica no próprio. */
export function AttendancePanel({
  on,
  onChange,
}: {
  on: boolean;
  onChange: () => void;
}) {
  return (
    <Panel
      icon="calendar"
      title="Eu também atendo"
      description="Um dono que atende ganha agenda, grade e serviços, e ocupa uma vaga."
    >
      <div className="flex items-start gap-4">
        <WriteSwitch
          closedInSupport
          on={on}
          aria-label="Eu também atendo"
          onClick={onChange}
          className="mt-0.5"
        />
        <p className="min-w-0 flex-1 text-sm leading-normal text-label">
          {on
            ? 'Ligado: você tem agenda e ocupa uma vaga. Perfil e grade em Meu perfil; serviços em Configurações › Profissionais.'
            : 'Desligado. Ligue para ganhar agenda, grade e serviços. Você passa a ocupar uma vaga; o custo aparece antes de confirmar.'}
        </p>
      </div>
    </Panel>
  );
}

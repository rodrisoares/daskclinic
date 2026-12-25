import { UserAvatar } from '@/components/user-avatar';
import { StatusTag } from '@/components/ui/status-tag';
import type { TagTone } from '@/components/ui/status-tag';
import { photoUrl } from '@/lib/images/person-photo';
import { initialsOf } from '@/lib/session/person';
import type { AvatarColor } from '@/lib/session/session';
import type { ClinicRole } from '@/lib/session/session-api';
import { roleText, SITUATION_NAMES } from '@/lib/team/people';
import type { Situation, TeamPerson } from '@/lib/team/people';
import { cn } from '@/lib/utils';

/** Aqui a cor é do papel, igual na etiqueta e no avatar. */
const ROLE_COLORS: Record<ClinicRole, AvatarColor> = {
  OWNER: 'rosa',
  PROFESSIONAL: 'azul',
  RECEPTION: 'laranja',
};

const ROLE_TAGS: Record<ClinicRole, string> = {
  OWNER: 'bg-pro-rosa-block text-pro-rosa-text',
  PROFESSIONAL: 'bg-pro-azul-block text-pro-azul-text',
  RECEPTION: 'bg-pro-laranja-bg text-pro-laranja-text',
};

const SITUATION_TONES: Record<Situation, TagTone> = {
  active: 'success',
  pending: 'info',
  expired: 'warning',
  disabled: 'neutral',
};

export function PersonAvatar({
  person: { name, role, situation, member },
  className,
}: {
  person: TeamPerson;
  className?: string;
}) {
  return (
    <UserAvatar
      initials={initialsOf(name)}
      color={ROLE_COLORS[role]}
      photo={photoUrl(member?.photo)}
      className={cn(
        'border border-current',
        ROLE_TAGS[role],
        // Quem não tem acesso agora fica só no contorno.
        situation !== 'active' && 'border-dashed bg-surface',
        className,
      )}
    />
  );
}

export function SituationTag({
  situation,
  children,
}: {
  situation: Situation;
  children?: string;
}) {
  return (
    <StatusTag tone={SITUATION_TONES[situation]}>
      {SITUATION_NAMES[situation]}
      {children}
    </StatusTag>
  );
}

/** O nome, com o "(você)" ao lado do próprio. */
export function PersonName({ person }: { person: TeamPerson }) {
  return (
    <>
      {person.name}
      {person.member?.isMe && (
        <span className="font-normal text-subtle"> (você)</span>
      )}
    </>
  );
}

/** O e-mail e, se há um novo esperando a pessoa confirmar, os dois. */
export function PersonEmail({
  person: { email, member },
  className,
}: {
  person: TeamPerson;
  className?: string;
}) {
  return (
    <>
      <span className={cn('wrap-anywhere text-subtle', className)}>
        {email}
      </span>
      {member?.pendingEmail && (
        <span className="text-xs leading-[1.35] font-medium wrap-anywhere text-tag-warning-text">
          E-mail novo aguardando confirmação: {member.pendingEmail}
        </span>
      )}
    </>
  );
}

/** A etiqueta do papel: "Dono(a) titular". */
export function RoleTag({ person }: { person: TeamPerson }) {
  return (
    <StatusTag className={ROLE_TAGS[person.role]}>{roleText(person)}</StatusTag>
  );
}

import { UserAvatar } from '@/components/user-avatar';
import {
  avatarColor,
  professionalInitials,
} from '@/lib/professionals/professional-texts';
import { professionalPhotoUrl } from '@/lib/professionals/professionals-api';
import type { ProfessionalPhoto } from '@/lib/professionals/professionals-api';
import type { AvatarColor } from '@/lib/session/session';
import { cn } from '@/lib/utils';

interface Pictured {
  id: string;
  displayName: string;
  color: string;
  photo: ProfessionalPhoto | null;
}

/** A foto do perfil profissional, ou as iniciais na cor da agenda. */
export const ProfessionalAvatar = ({
  professional: { id, displayName, color, photo },
  className,
}: {
  professional: Pictured;
  className?: string;
}) => (
  <UserAvatar
    initials={professionalInitials(displayName)}
    color={avatarColor(color)}
    photo={professionalPhotoUrl(id, photo)}
    className={className}
  />
);

const PILLS: Record<AvatarColor, string> = {
  rosa: 'border-pro-rosa-block-border bg-pro-rosa-block text-pro-rosa-text',
  azul: 'border-pro-azul-block-border bg-pro-azul-block text-pro-azul-text',
  verde: 'border-pro-verde-block-border bg-pro-verde-block text-pro-verde-text',
  lilas: 'border-pro-lilas-block-border bg-pro-lilas-block text-pro-lilas-text',
  laranja:
    'border-pro-laranja-block-border bg-pro-laranja-block text-pro-laranja-text',
  cinza: 'border-surface-border bg-team-cinza-bg text-team-cinza-text',
  agua: 'border-surface-border bg-team-agua-bg text-team-agua-text',
};

/** O nome com as iniciais, na cor de quem atende. */
export function ProfessionalPill({
  professional,
  name = professional.displayName,
  small,
}: {
  professional: Pictured;
  /** Um nome mais curto, se couber pouco. */
  name?: string;
  small?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center rounded-[15px] border font-medium',
        small
          ? 'gap-[5px] py-0.5 pr-2 pl-0.5 text-xs'
          : 'gap-1.5 py-[3px] pr-2.5 pl-[3px] text-sm',
        PILLS[avatarColor(professional.color)],
      )}
    >
      <ProfessionalAvatar
        professional={professional}
        className={cn(
          'bg-surface text-[10px]',
          small ? 'size-[18px] text-[9px]' : 'size-[22px]',
        )}
      />
      <span className="min-w-0 wrap-anywhere">{name}</span>
    </span>
  );
}

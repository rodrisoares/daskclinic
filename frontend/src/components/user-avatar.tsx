import { useImage } from '@/lib/images/use-image';
import type { AvatarColor } from '@/lib/session/session';
import { cn } from '@/lib/utils';

const COLORS: Record<AvatarColor, string> = {
  rosa: 'bg-pro-rosa-bg text-pro-rosa-text',
  azul: 'bg-pro-azul-bg text-pro-azul-text',
  verde: 'bg-pro-verde-bg text-pro-verde-text',
  lilas: 'bg-pro-lilas-bg text-pro-lilas-text',
  laranja: 'bg-pro-laranja-bg text-pro-laranja-text',
  cinza: 'bg-team-cinza-bg text-team-cinza-text',
  agua: 'bg-team-agua-bg text-team-agua-text',
};

interface UserAvatarProps {
  initials: string;
  color: AvatarColor;
  /** O endereço da foto. Sem ela, ou se não abrir, ficam as iniciais. */
  photo?: string | null;
  /** O tamanho do círculo e da letra. */
  className?: string;
}

/** A foto ou as iniciais num círculo. É decorativo: o nome fica no texto ou no botão. */
export function UserAvatar({
  initials,
  color,
  photo,
  className,
}: UserAvatarProps) {
  const { src, onError } = useImage(photo);
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative flex size-8 flex-none items-center justify-center rounded-full text-xs font-bold',
        COLORS[color],
        className,
      )}
    >
      {initials}
      {src && (
        <img
          src={src}
          alt=""
          draggable={false}
          onError={onError}
          className="absolute inset-0 size-full rounded-full object-cover"
        />
      )}
    </span>
  );
}

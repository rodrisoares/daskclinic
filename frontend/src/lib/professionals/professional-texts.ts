import { SERVICE_COLORS } from '@/lib/services/service-texts';
import { firstNameOf, initialsOf } from '@/lib/session/person';
import type { AvatarColor } from '@/lib/session/session';
import { ROLE_NAMES } from '@/lib/team/people';
import type { Professional } from './professionals-api';

const TITLE = /^(dra?|profa?)\.?\s+/i;

/** "Dra. Ana Lima" vira "AL": o tratamento não conta. */
export const professionalInitials = (displayName: string): string =>
  initialsOf(displayName.replace(TITLE, '')) || initialsOf(displayName);

/** "Dra. Ana Lima" vira "Dra. Ana"; "Carla Souza", "Carla". */
export function shortName(displayName: string): string {
  const title = TITLE.exec(displayName)?.[0] ?? '';
  return `${title}${firstNameOf(displayName.slice(title.length))}`.trim();
}

const AVATAR_COLORS: Record<string, AvatarColor> = {
  '#D6457A': 'rosa',
  '#1976D2': 'azul',
  '#7C5CC4': 'lilas',
  '#2E9E5B': 'verde',
  '#E07B1F': 'laranja',
  '#475467': 'cinza',
};

/** A cor clara das iniciais, a partir da cor na agenda. */
export const avatarColor = (hex: string): AvatarColor =>
  AVATAR_COLORS[hex] ?? 'cinza';

export const professionalRole = ({
  role,
  isHolder,
}: Pick<Professional, 'role' | 'isHolder'>): string =>
  role === 'OWNER'
    ? `${ROLE_NAMES.OWNER}${isHolder ? ' titular' : ''} · também atende`
    : ROLE_NAMES.PROFESSIONAL;

/** As cores da agenda, com quem já usa cada uma. */
export const colorOptions = (
  professionals: Professional[],
  self: Professional,
) =>
  SERVICE_COLORS.map((color) => {
    const others = professionals.filter(
      ({ id, color: used }) => id !== self.id && used === color.hex,
    );
    const names = others.map(({ displayName }) => shortName(displayName));
    return {
      ...color,
      usedBy: names,
      note:
        color.hex === self.color
          ? 'Atual'
          : names.length > 0
            ? `Usada por ${names.join(', ')}`
            : 'Livre',
    };
  });

import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { insideText, outsideText } from '@/lib/plan/team-seats';
import type { Team } from '@/lib/plan/team-seats';
import { cn } from '@/lib/utils';

interface Token {
  name: string;
  detail: string;
  icon: IconName;
  colors: string;
}

/** Quantas fichas aparecem antes do "+N". */
const MAX_INSIDE = 24;
const MAX_OUTSIDE = 12;

const OUTSIDE = 'border-site-line bg-[#f2f4f7] text-label';
const PROFESSIONAL: Token = {
  name: 'Profissional',
  detail: 'atende',
  icon: 'person',
  colors: 'border-brand bg-brand text-white',
};
const RECEPTIONIST: Token = {
  name: 'Recepção',
  detail: 'sem agenda',
  icon: 'headphones',
  colors: OUTSIDE,
};
const FREE_SEAT: Token = {
  name: 'Vaga livre',
  detail: 'o mínimo é 1',
  icon: 'plus',
  colors: 'border-dashed border-input-border bg-surface text-label',
};

/** As fichas que cabem. As que sobram viram uma só, com a conta delas. */
function shorten(tokens: Token[], max: number): Token[] {
  if (tokens.length <= max) return tokens;
  return [
    ...tokens.slice(0, max - 1),
    {
      name: `+${tokens.length - max + 1}`,
      detail: 'no total',
      icon: 'plus',
      colors: 'border-site-line bg-surface text-label',
    },
  ];
}

function TokenList({
  label,
  tokens,
  height,
}: {
  label: string;
  tokens: Token[];
  height: string;
}) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {tokens.map(({ name, detail, icon, colors }, index) => (
        <li
          key={index}
          className={cn(
            'flex w-[90px] flex-col items-center justify-center gap-[3px] rounded-xl border text-center leading-[1.15]',
            height,
            colors,
          )}
        >
          <Icon name={icon} size={20} />
          <span className="text-[12.5px] font-semibold">{name}</span>
          <span className="text-[11.5px]">{detail}</span>
        </li>
      ))}
    </ul>
  );
}

/** Quem ocupa vaga e quem fica de fora, com uma ficha por pessoa. */
export function TeamSeats({ team }: { team: Team }) {
  const { ownerSees, professionals, receptionists } = team;
  const inside: Token[] = [
    ...(ownerSees
      ? [
          {
            name: 'Dono(a)',
            detail: 'atende',
            icon: 'person' as const,
            colors: 'border-[#0d47a1] bg-[#0d47a1] text-white',
          },
        ]
      : []),
    ...Array.from({ length: professionals }, () => PROFESSIONAL),
  ];
  const isEmpty = inside.length === 0;
  const outside: Token[] = [
    ...(ownerSees
      ? []
      : [
          {
            name: 'Dono(a)',
            detail: 'não atende',
            icon: 'person' as const,
            colors: OUTSIDE,
          },
        ]),
    ...Array.from({ length: receptionists }, () => RECEPTIONIST),
  ];

  return (
    <div className="flex flex-col gap-3.5">
      <TokenList
        label="Quem ocupa vaga"
        tokens={isEmpty ? [FREE_SEAT] : shorten(inside, MAX_INSIDE)}
        height="h-[74px]"
      />
      <p
        aria-live="polite"
        className={cn(
          'text-[15px] leading-normal',
          isEmpty &&
            'rounded-lg border border-[#fedf89] bg-[#fffaeb] px-3 py-2.5 text-[#7a2e0e]',
        )}
      >
        {insideText(team)}
      </p>
      <div className="flex flex-col gap-2.5 border-t border-dashed border-[#c9d1dc] pt-3.5">
        {outside.length > 0 && (
          <TokenList
            label="Fora das vagas"
            tokens={shorten(outside, MAX_OUTSIDE)}
            height="h-16"
          />
        )}
        <p className="text-[14px] leading-normal text-subtle">
          {outsideText(team)}
        </p>
      </div>
    </div>
  );
}

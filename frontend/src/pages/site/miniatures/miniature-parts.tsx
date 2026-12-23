import { BrandMark } from '@/components/brand';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';
import './miniature.css';

const PEOPLE = {
  AL: 'bg-[#f3c6da] text-[#6b1d45]',
  FL: 'bg-[#fde7c8] text-[#7a3e00]',
};

/** A barra do topo das miniaturas. No celular, sem a busca. */
export function MiniTop({
  compact,
  person = 'AL',
}: {
  compact?: boolean;
  /** Quem está usando o sistema na miniatura. */
  person?: keyof typeof PEOPLE;
}) {
  return (
    <div className="mini-top">
      <BrandMark className="size-[22px] rounded-sm text-[12px]" />
      <span className="mini-pill">
        Clínica Modelo
        <Icon name="chevronDown" size={11} strokeWidth={2} />
      </span>
      {!compact && (
        <span className="mini-search">
          <Icon name="search" size={12} strokeWidth={2} />
          Buscar paciente
        </span>
      )}
      <span className="ml-auto flex items-center gap-2.5 text-[#344054]">
        <Icon name="bell" size={15} strokeWidth={2} />
        <span className={cn('mini-avatar size-6 text-[10px]', PEOPLE[person])}>
          {person}
        </span>
      </span>
    </div>
  );
}

const SIDE_ICONS = [
  'home',
  'calendar',
  'patients',
  'funnel',
  'wallet',
  'chart',
  'box',
  'sliders',
] as const satisfies IconName[];

/** O menu lateral das miniaturas, recolhido. */
export function MiniSide({
  current,
}: {
  current: (typeof SIDE_ICONS)[number];
}) {
  return (
    <div className="mini-side">
      {SIDE_ICONS.map((name) => (
        <span
          key={name}
          className={cn(
            'mini-side-item',
            name === current && 'mini-side-current',
          )}
        >
          <Icon name={name} size={16} />
        </span>
      ))}
    </div>
  );
}

import { SERVICE_COLORS } from '@/lib/services/service-texts';
import { cn } from '@/lib/utils';

/** As cores da agenda, em bolinhas, com uma escolhida. */
export const ColorDots = ({
  label,
  value,
  onChange,
}: {
  /** O nome do grupo, para o leitor de tela. */
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {SERVICE_COLORS.map(({ hex, name, text }) => {
      const on = hex === value;
      return (
        <button
          key={hex}
          type="button"
          aria-label={name}
          aria-pressed={on}
          onClick={() => onChange(hex)}
          style={{ background: hex, color: text }}
          className={cn(
            'size-11 rounded-full text-[19px] leading-none font-bold disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) md:size-[34px]',
            on ? 'border-[3px] border-foreground' : 'border-2 border-surface',
          )}
        >
          {on && '✓'}
        </button>
      );
    })}
  </div>
);

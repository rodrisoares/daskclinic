import type { ReactNode } from 'react';
import { CHECK } from '@/components/form/control-styles';
import { cn } from '@/lib/utils';

/** Um quadro com o que acontece ao confirmar. */
export function EffectBox({
  title,
  effects,
}: {
  title: string;
  effects: string[];
}) {
  return (
    <div className="flex flex-col gap-1.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-foreground">
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="flex list-disc flex-col gap-[5px] pl-[18px] text-sm leading-[1.45] wrap-anywhere">
        {effects.map((effect) => (
          <li key={effect}>{effect}</li>
        ))}
      </ul>
    </div>
  );
}

interface ChoiceCardProps {
  name: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/** Uma opção de escolha única em cartão. O texto todo é clicável. */
export function ChoiceCard({
  name,
  checked,
  onChange,
  disabled,
  className,
  children,
}: ChoiceCardProps) {
  return (
    <label
      className={cn(
        'flex min-w-0 cursor-pointer items-start gap-2.5 rounded-lg border border-input-border px-3 py-2.5 has-checked:border-brand has-checked:bg-surface-active has-disabled:cursor-not-allowed has-disabled:border-dashed has-disabled:text-subtle',
        className,
      )}
    >
      <input
        type="radio"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className={CHECK}
      />
      {children}
    </label>
  );
}

import { useState } from 'react';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';

interface CountStepperProps {
  id: string;
  label: string;
  hint: string;
  value: number;
  max: number;
  /** Os nomes dos dois botões, para o leitor de tela. */
  less: string;
  more: string;
  onChange: (value: number) => void;
}

/** Uma quantidade do simulador, a partir de zero. */
export function CountStepper({
  id,
  label,
  hint,
  value,
  max,
  less,
  more,
  onChange,
}: CountStepperProps) {
  // O campo apagado fica vazio até a pessoa digitar ou sair dele.
  const [isEmpty, setIsEmpty] = useState(false);
  const step = (to: number, name: string, icon: 'minus' | 'plus') => {
    const isBlocked = to < 0 || to > max;
    return (
      <button
        type="button"
        aria-label={name}
        aria-disabled={isBlocked || undefined}
        onClick={() => {
          if (isBlocked) return;
          setIsEmpty(false);
          onChange(to);
        }}
        className={cn(
          'flex w-[42px] items-center justify-center -outline-offset-2',
          isBlocked ? 'cursor-not-allowed opacity-55' : 'hover:bg-surface-root',
        )}
      >
        <Icon name={icon} strokeWidth={2} />
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold">
        {label}
      </label>
      <div className="inline-flex h-[46px] items-stretch self-start overflow-hidden rounded-[11px] border border-input-border bg-surface">
        {step(value - 1, less, 'minus')}
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-describedby={`${id}-dica`}
          value={isEmpty ? '' : value}
          onChange={({ target }) => {
            const digits = target.value.replace(/\D/g, '').slice(0, 4);
            setIsEmpty(digits === '');
            if (digits) onChange(Math.min(max, Number(digits)));
          }}
          onBlur={() => setIsEmpty(false)}
          className="w-[58px] border-x border-site-line bg-transparent text-center font-heading text-[18px] font-semibold -outline-offset-2"
        />
        {step(value + 1, more, 'plus')}
      </div>
      <span
        id={`${id}-dica`}
        className="text-[13px] leading-[1.45] text-subtle"
      >
        {hint}
      </span>
    </div>
  );
}

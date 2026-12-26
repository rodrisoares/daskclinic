import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { TEXTAREA } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import type { StepsEditorState } from '@/hooks/use-steps-editor';
import { MAX_STEPS, moveStep, newStep } from '@/lib/services/protocol';
import type { StepDraft } from '@/lib/services/protocol';
import type { ProtocolStep } from '@/lib/services/services-api';
import { cn } from '@/lib/utils';

function StepButton({
  icon,
  label,
  disabled,
  danger,
  onClick,
}: {
  icon: IconName;
  label: string;
  /** Continua com o foco, para o teclado não se perder. */
  disabled?: boolean;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onClick={() => !disabled && onClick()}
      className={cn(
        'inline-flex size-11 flex-none items-center justify-center rounded-[9px] border border-button-secondary-border bg-button-secondary aria-disabled:cursor-not-allowed aria-disabled:opacity-(--button-disabled-opacity) md:size-[34px]',
        danger ? 'text-error-text' : 'text-label',
      )}
    >
      <Icon name={icon} size={16} strokeWidth={2} />
    </button>
  );
}

const StepNumber = ({ children }: { children: number }) => (
  <span
    aria-hidden="true"
    className="flex size-7 flex-none items-center justify-center rounded-full bg-brand-soft text-[13px] leading-none font-semibold text-brand-soft-text"
  >
    {children}
  </span>
);

/** Os passos numerados, só para ler. */
export const StepsList = ({
  steps,
  label = 'Passos do protocolo da clínica',
}: {
  steps: ProtocolStep[];
  label?: string;
}) => (
  <ol aria-label={label} className="flex flex-col gap-2">
    {steps.map(({ text }, index) => (
      <li
        key={index}
        className="flex items-start gap-3 rounded-xl border border-surface-border bg-surface px-3.5 py-2.5"
      >
        <StepNumber>{index + 1}</StepNumber>
        <span className="min-w-0 flex-1 pt-[3px] text-sm leading-normal wrap-anywhere whitespace-pre-line">
          {text}
        </span>
      </li>
    ))}
  </ol>
);

/** Escrever, ordenar e tirar os passos. */
export function StepsEditor({
  editor: { steps, change, saving },
  emptyText,
  focusNew = false,
  noteOf,
}: {
  editor: StepsEditorState;
  /** O que aparece sem nenhum passo. */
  emptyText: string;
  /** O último passo recebe o foco ao abrir. */
  focusNew?: boolean;
  /** Algo a dizer de um passo, embaixo dele. Com algo, ele fica marcado. */
  noteOf?: (index: number) => ReactNode;
}) {
  const baseId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  // Um objeto novo a cada pedido: o mesmo passo pode receber o foco de novo.
  const [focusOn, setFocusOn] = useState<StepDraft | null>(
    focusNew ? (steps[steps.length - 1] ?? null) : null,
  );

  // O passo que acabou de entrar recebe o foco.
  useEffect(() => {
    if (!focusOn) return;
    const timer = setTimeout(() => {
      document.getElementById(`${baseId}-${focusOn.key}`)?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [focusOn, baseId]);

  const add = () => {
    const step = newStep();
    change([...steps, step]);
    setFocusOn({ ...step });
  };
  const remove = (index: number) => {
    change(steps.filter((_, other) => other !== index));
    // O botão clicado some com o passo.
    const neighbor = steps[index + 1] ?? steps[index - 1];
    if (neighbor) setFocusOn({ ...neighbor });
    else addRef.current?.focus();
  };

  return (
    <>
      {steps.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input-border p-3.5 text-center text-sm text-label">
          {emptyText}
        </p>
      ) : (
        <ol aria-label="Passos" className="flex flex-none flex-col gap-2.5">
          {steps.map(({ key, text }, index) => {
            const number = index + 1;
            const id = `${baseId}-${key}`;
            const note = noteOf?.(index);
            const marked = Boolean(note);
            return (
              <li
                key={key}
                className={cn(
                  'flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5',
                  marked &&
                    'border-warning-soft-border bg-warning-soft inset-shadow-[3px_0_0_var(--warning-strong-text)]',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <StepNumber>{number}</StepNumber>
                  <label
                    htmlFor={id}
                    className="min-w-0 flex-1 text-[13px] font-semibold text-label"
                  >
                    Passo {number}
                  </label>
                  <span className="flex flex-none gap-1.5">
                    <StepButton
                      icon="arrowUp"
                      label={`Subir o passo ${number}`}
                      disabled={saving || index === 0}
                      onClick={() => change(moveStep(steps, index, -1))}
                    />
                    <StepButton
                      icon="arrowDown"
                      label={`Descer o passo ${number}`}
                      disabled={saving || number === steps.length}
                      onClick={() => change(moveStep(steps, index, 1))}
                    />
                    <StepButton
                      icon="trash"
                      label={`Remover o passo ${number}`}
                      danger
                      disabled={saving}
                      onClick={() => remove(index)}
                    />
                  </span>
                </div>
                <textarea
                  id={id}
                  rows={2}
                  value={text}
                  readOnly={saving}
                  placeholder="Descreva o passo"
                  onChange={({ target }) =>
                    change(
                      steps.map((step) =>
                        step.key === key
                          ? { ...step, text: target.value }
                          : step,
                      ),
                    )
                  }
                  className={cn(TEXTAREA, 'min-h-[60px] py-2')}
                />
                {note}
              </li>
            );
          })}
        </ol>
      )}
      <Button
        ref={addRef}
        variant="secondary"
        className="self-start max-md:h-11"
        disabled={saving || steps.length >= MAX_STEPS}
        onClick={add}
      >
        <Icon name="plus" size={16} strokeWidth={2} />
        Adicionar passo
      </Button>
      {steps.length >= MAX_STEPS && (
        <p className="text-[13px] text-subtle">
          O protocolo vai até {MAX_STEPS} passos.
        </p>
      )}
    </>
  );
}

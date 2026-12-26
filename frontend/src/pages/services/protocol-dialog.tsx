import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { TEXTAREA } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import {
  isSameProtocol,
  MAX_STEPS,
  moveStep,
  newStep,
  protocolProblem,
  toSteps,
} from '@/lib/services/protocol';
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
export const StepsList = ({ steps }: { steps: ProtocolStep[] }) => (
  <ol
    aria-label="Passos do protocolo da clínica"
    className="flex flex-col gap-2"
  >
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

interface ProtocolDialogProps {
  open: boolean;
  onClose: () => void;
  serviceName: string;
  steps: ProtocolStep[];
  /** Já abre com um passo vazio. */
  startAdding: boolean;
  /** Recebe os passos prontos. A falha aparece na janela. */
  onSave: (steps: ProtocolStep[]) => Promise<void>;
  /** Nada mudou: a janela só fecha. */
  onSame: () => void;
  /** A pergunta da tela de trás, enquanto a janela não tem a dela. */
  pageGuard: ReactNode;
}

/** Escrever, ordenar e tirar os passos do protocolo. */
export function ProtocolDialog({
  open,
  onClose,
  serviceName,
  steps: saved,
  startAdding,
  onSave,
  onSame,
  pageGuard,
}: ProtocolDialogProps) {
  const baseId = useId();
  const addRef = useRef<HTMLButtonElement>(null);
  const [steps, setSteps] = useState<StepDraft[]>(() => [
    ...saved.map(newStep),
    ...(startAdding ? [newStep()] : []),
  ]);
  // Um objeto novo a cada pedido: o mesmo passo pode receber o foco de novo.
  const [focusOn, setFocusOn] = useState<StepDraft | null>(
    startAdding ? (steps[steps.length - 1] ?? null) : null,
  );
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const next = toSteps(steps);
  // Um passo vazio que acabou de entrar não é nada a perder.
  const dirty = !isSameProtocol(
    saved,
    next.filter(({ id, text }) => id || text !== ''),
  );

  // O passo que acabou de entrar recebe o foco.
  useEffect(() => {
    if (!focusOn) return;
    const timer = setTimeout(() => {
      document.getElementById(`${baseId}-${focusOn.key}`)?.focus();
    }, 0);
    return () => clearTimeout(timer);
  }, [focusOn, baseId]);

  const change = (steps: StepDraft[]) => {
    setSteps(steps);
    setProblem('');
  };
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

  const save = async () => {
    if (saving) return;
    const found = protocolProblem(next);
    if (found) return setProblem(found);
    if (isSameProtocol(saved, next)) return onSame();
    setSaving(true);
    setProblem('');
    try {
      await onSave(next);
    } catch (error) {
      if (!isSessionOver(error)) setProblem(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Editar protocolo"
      subtitle={`${serviceName} · protocolo da clínica. Passos numerados, só texto.`}
      width={720}
      dirty={dirty}
      busy={saving}
      footer={
        <>
          <ModalCancel busy={saving} />
          <Button
            loading={saving}
            loadingText="Salvando..."
            onClick={() => void save()}
          >
            Salvar protocolo
          </Button>
        </>
      }
    >
      {steps.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input-border p-3.5 text-center text-sm text-label">
          Nenhum passo ainda. Sem passos, o botão &quot;Ver protocolo&quot; não
          aparece no atendimento.
        </p>
      ) : (
        <ol aria-label="Passos" className="flex flex-none flex-col gap-2.5">
          {steps.map(({ key, text }, index) => {
            const number = index + 1;
            const id = `${baseId}-${key}`;
            return (
              <li
                key={key}
                className="flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5"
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
      <p className="text-[13px] text-subtle">Toda mudança fica na auditoria.</p>
      {problem && <Notice tone="error">{problem}</Notice>}
      {open && !dirty && !saving && pageGuard}
    </Modal>
  );
}

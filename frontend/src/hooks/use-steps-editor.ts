import { useState } from 'react';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import {
  isSameProtocol,
  newStep,
  protocolProblem,
  toSteps,
} from '@/lib/services/protocol';
import type { StepDraft } from '@/lib/services/protocol';
import type { ProtocolStep } from '@/lib/services/services-api';

/** Os passos de uma janela, enquanto alguém escreve. */
export function useStepsEditor({
  saved,
  startAdding = false,
  emptyProblem = '',
  onSave,
  onSame,
}: {
  saved: ProtocolStep[];
  /** Já abre com um passo vazio. */
  startAdding?: boolean;
  /** O erro de salvar sem nenhum passo, quando isso não vale. */
  emptyProblem?: string;
  /** Recebe os passos prontos. A falha aparece na janela. */
  onSave: (steps: ProtocolStep[]) => Promise<void>;
  /** Nada mudou. Sem ela, salva do mesmo jeito. */
  onSame?: () => void;
}) {
  const [steps, setSteps] = useState<StepDraft[]>(() => [
    ...saved.map(newStep),
    ...(startAdding ? [newStep()] : []),
  ]);
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const next = toSteps(steps);
  // Um passo vazio que acabou de entrar não é nada a perder.
  const dirty = !isSameProtocol(
    saved,
    next.filter(({ id, text }) => id || text),
  );
  const submit = async () => {
    if (saving) return;
    const found =
      steps.length === 0 && emptyProblem ? emptyProblem : protocolProblem(next);
    if (found) return setProblem(found);
    if (onSame && isSameProtocol(saved, next)) return onSame();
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
  return {
    steps,
    next,
    dirty,
    saving,
    problem,
    submit,
    change: (steps: StepDraft[]) => {
      setSteps(steps);
      setProblem('');
    },
  };
}

export type StepsEditorState = ReturnType<typeof useStepsEditor>;

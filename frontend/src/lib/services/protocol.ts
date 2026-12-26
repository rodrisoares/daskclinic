import { countText } from './service-texts';
import type { ProtocolStep } from './services-api';

export const MAX_STEPS = 50;
export const MAX_STEP_LENGTH = 1000;

/** Um passo na janela. A `key` existe também no que ainda não foi salvo. */
export interface StepDraft extends ProtocolStep {
  key: string;
}

let lastKey = 0;
export const newStep = (step: ProtocolStep = { text: '' }): StepDraft => ({
  ...step,
  key: `passo-${++lastKey}`,
});

export const stepsText = (count: number): string =>
  countText(count, 'passo', 'passos');

/** Troca o passo de lugar com o vizinho. */
export function moveStep(
  steps: StepDraft[],
  index: number,
  by: -1 | 1,
): StepDraft[] {
  const to = index + by;
  if (to < 0 || to >= steps.length) return steps;
  const next = [...steps];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

/** Como vai para a API. */
export const toSteps = (steps: StepDraft[]): ProtocolStep[] =>
  steps.map(({ id, text }) => ({ ...(id && { id }), text: text.trim() }));

export const isSameProtocol = (
  before: ProtocolStep[],
  after: ProtocolStep[],
): boolean =>
  before.length === after.length &&
  before.every(
    ({ id, text }, index) =>
      id === after[index].id && text === after[index].text,
  );

/** O que impede de salvar os passos, ou vazio. */
export function protocolProblem(steps: ProtocolStep[]): string {
  const empty = steps.findIndex(({ text }) => text.trim() === '');
  if (empty !== -1)
    return `Preencha ou remova o passo ${empty + 1} para salvar.`;
  const long = steps.findIndex(
    ({ text }) => text.trim().length > MAX_STEP_LENGTH,
  );
  return long === -1
    ? ''
    : `O passo ${long + 1} passou de 1.000 letras. Encurte ou divida em dois.`;
}

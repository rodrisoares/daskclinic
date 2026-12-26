import type {
  ClinicProtocol,
  OwnProtocol,
} from '@/lib/professionals/professionals-api';
import { joinNames } from '@/lib/session/person';
import { stepsText } from './protocol';
import type { ProtocolStep } from './services-api';

type Step = Required<ProtocolStep>;

/** Um passo da clínica, com o que mudou desde a última conferência. */
export interface ClinicStep extends Step {
  mark: 'changed' | 'new' | null;
  /** O texto de antes, se mudou. */
  before: string;
}

/** O que a clínica mudou depois que a versão foi escrita ou conferida. */
export function clinicChanges(
  clinic: Pick<ClinicProtocol, 'steps'>,
  own: Pick<OwnProtocol, 'seenSteps' | 'isOutdated'>,
) {
  const seen = new Map(own.seenSteps.map(({ id, text }) => [id, text]));
  const steps = clinic.steps.map((step): ClinicStep => {
    const before = seen.get(step.id);
    if (!own.isOutdated || before === step.text) {
      return { ...step, mark: null, before: '' };
    }
    return before === undefined
      ? { ...step, mark: 'new', before: '' }
      : { ...step, mark: 'changed', before };
  });
  const removed = own.isOutdated
    ? own.seenSteps.filter(({ id }) =>
        clinic.steps.every((step) => step.id !== id),
      )
    : [];
  const numbers = (mark: ClinicStep['mark']) =>
    steps.flatMap((step, index) => (step.mark === mark ? [index + 1] : []));
  return { steps, removed, changed: numbers('changed'), added: numbers('new') };
}

export type ClinicChanges = ReturnType<typeof clinicChanges>;

const stepList = (numbers: number[]) =>
  `${numbers.length === 1 ? 'o passo' : 'os passos'} ${joinNames(numbers.map(String))}`;

/** "mudou o passo 3 e criou o passo 7", ou "mudou a ordem dos passos". */
export function changesText({
  changed,
  added,
  removed,
}: ClinicChanges): string {
  const parts = [
    ...(changed.length > 0 ? [`mudou ${stepList(changed)}`] : []),
    ...(added.length > 0 ? [`criou ${stepList(added)}`] : []),
    ...(removed.length > 0
      ? [
          removed.length === 1
            ? 'tirou 1 passo'
            : `tirou ${removed.length} passos`,
        ]
      : []),
  ];
  return parts.length > 0 ? joinNames(parts) : 'mudou a ordem dos passos';
}

/** Os passos novos da clínica que a versão não tem. */
export function missingText(changes: ClinicChanges, own: Step[]): string {
  const missing = changes.steps.flatMap((step, index) =>
    step.mark === 'new' && own.every(({ text }) => text !== step.text)
      ? [index + 1]
      : [],
  );
  if (missing.length === 0) return '';
  return `Não tem ${stepList(missing)} da clínica, que ${missing.length === 1 ? 'é novo' : 'são novos'}.`;
}

export interface ComparedLine {
  clinic: string;
  own: string;
  /** "Diferente", "Só nesta versão", "Falta nesta versão", ou vazio. */
  note: string;
  /** A clínica mudou ou criou este passo. */
  clinicMark: ClinicStep['mark'];
  /** A versão ainda tem o texto que a clínica trocou. */
  isOldText: boolean;
}

/** As duas versões lado a lado, passo a passo. */
export function compareLines(
  clinic: Pick<ClinicProtocol, 'steps'>,
  own: OwnProtocol,
): ComparedLine[] {
  const { steps } = clinicChanges(clinic, own);
  const length = Math.max(steps.length, own.steps.length);
  return Array.from({ length }, (_, index) => {
    const theirs = steps[index];
    const mine = own.steps[index]?.text ?? '';
    const text = theirs?.text ?? '';
    return {
      clinic: text,
      own: mine,
      note:
        text === mine
          ? ''
          : !text
            ? 'Só nesta versão'
            : !mine
              ? 'Falta nesta versão'
              : 'Diferente',
      clinicMark: theirs?.mark ?? null,
      isOldText: mine !== '' && theirs?.before === mine,
    };
  });
}

export const differenceText = (count: number): string =>
  count === 0
    ? 'Igual ao protocolo da clínica.'
    : count === 1
      ? '1 passo diferente do protocolo da clínica.'
      : `${count} passos diferentes do protocolo da clínica.`;

/** Como um passo em edição se compara com os da clínica. */
export function stepNote(steps: ProtocolStep[], index: number, clinic: Step[]) {
  const text = steps[index].text.trim();
  const theirs = clinic.map((step) => step.text);
  if (!text || theirs.includes(text)) return null;
  const pair = theirs[index];
  const isPair =
    pair !== undefined && steps.every((step) => step.text.trim() !== pair);
  return isPair
    ? { label: 'Diferente da clínica', clinic: pair }
    : { label: 'Só nesta versão', clinic: '' };
}

/** Os passos da clínica que a versão em edição não tem, nem trocados. */
export function missingSteps(
  steps: ProtocolStep[],
  clinic: Step[],
): { number: number; text: string }[] {
  const mine = steps.map(({ text }) => text.trim());
  const theirs = clinic.map(({ text }) => text);
  return theirs.flatMap((text, index) => {
    if (mine.includes(text)) return [];
    const swapped = Boolean(mine[index]) && !theirs.includes(mine[index]);
    return swapped ? [] : [{ number: index + 1, text }];
  });
}

/** "7 passos · de 25/11/2026, editada por você". */
export const versionText = (
  { steps, updatedAt, updatedByMe }: OwnProtocol,
  dateOf: (at: string) => string,
): string =>
  `${stepsText(steps.length)} · versão de ${dateOf(updatedAt)}${updatedByMe ? ', editada por você' : ''}`;

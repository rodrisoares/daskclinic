import { useState } from 'react';
import type { ReactNode } from 'react';
import { StepsEditor } from '@/components/protocol/steps-editor';
import { useStepsEditor } from '@/hooks/use-steps-editor';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { shortName } from '@/lib/professionals/professional-texts';
import type { OwnProtocol } from '@/lib/professionals/professionals-api';
import { stepsText } from '@/lib/services/protocol';
import {
  compareLines,
  differenceText,
  missingSteps,
  stepNote,
  versionText,
} from '@/lib/services/protocol-diff';
import type { ComparedLine } from '@/lib/services/protocol-diff';
import type {
  Protocol,
  ProtocolStep,
  ServicePerformer,
} from '@/lib/services/services-api';
import { cn } from '@/lib/utils';

interface VersionDialogProps {
  open: boolean;
  onClose: () => void;
  serviceName: string;
  person: ServicePerformer;
  version: OwnProtocol;
  clinic: Protocol;
  dateOf: (at: string) => string;
  /** Grava a versão. A falha aparece na janela. */
  /** Leva também a data do protocolo da clínica que a janela mostrava. */
  onSave: (steps: ProtocolStep[], seenAt: string) => Promise<void>;
  onSame: () => void;
  /** A pergunta da tela de trás, enquanto a janela não tem a dela. */
  pageGuard: ReactNode;
}

const HEAD = 'flex flex-col gap-px py-2 text-[13px] font-semibold';
const COLUMNS = 'px-3 gap-x-3 md:grid-cols-[48px_minmax(0,1fr)_minmax(0,1fr)]';
const CELL =
  'flex min-w-0 flex-col items-start gap-1.5 text-sm leading-normal wrap-anywhere whitespace-pre-line';

function Line({
  line: { clinic, own, note, clinicMark, isOldText },
  number,
  date,
  name,
}: {
  line: ComparedLine;
  number: number;
  date: string;
  name: string;
}) {
  const label = (text: string) => (
    <span className="text-xs font-semibold text-subtle md:sr-only">{text}</span>
  );
  return (
    <li
      className={cn(
        'grid gap-y-2 border-t border-overlay-divider py-2.5',
        COLUMNS,
        note &&
          'bg-warning-soft inset-shadow-[3px_0_0_var(--warning-strong-text)]',
      )}
    >
      <span className="text-sm font-semibold text-link">
        <span className="md:sr-only">Passo </span>
        {number}
      </span>
      <span className={CELL}>
        {label('Da clínica')}
        <span>{clinic || '—'}</span>
        {clinicMark && (
          <StatusTag tone="info">
            {clinicMark === 'new' ? 'Novo' : 'Mudou'} em {date}
          </StatusTag>
        )}
      </span>
      <span className={CELL}>
        {label(`De ${name}`)}
        <span>{own || '—'}</span>
        {note && (
          <StatusTag
            tone="warning"
            className="dark:inset-ring dark:inset-ring-warning-soft-border"
          >
            {note}
          </StatusTag>
        )}
        {isOldText && (
          <span className="text-xs text-warning-soft-text">
            É o texto de antes da mudança de {date}.
          </span>
        )}
      </span>
    </li>
  );
}

function CompareWindow({
  open,
  onClose,
  serviceName,
  person,
  version,
  clinic,
  dateOf,
  pageGuard,
  onEdit,
}: VersionDialogProps & { onEdit: () => void }) {
  const lines = compareLines(clinic, version);
  const name = shortName(person.displayName);
  const date = dateOf(clinic.updatedAt);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Versão de ${person.displayName}`}
      subtitle={`${serviceName} · comparada com o protocolo da clínica`}
      width={960}
      footer={
        <>
          <ModalCancel>Fechar</ModalCancel>
          <WriteButton icon="pencil" onClick={onEdit}>
            Editar a versão de {name}
          </WriteButton>
        </>
      }
    >
      {version.isOutdated ? (
        <Notice tone="warning">
          <strong className="font-semibold">
            Versão própria · a clínica mudou depois.
          </strong>{' '}
          A clínica mudou o protocolo em {date}, depois desta versão, e {name}{' '}
          ainda não conferiu.
        </Notice>
      ) : (
        <StatusTag tone="info" className="self-start">
          Versão própria
        </StatusTag>
      )}
      <p className="flex items-center gap-2 text-[13px] text-label">
        <span
          aria-hidden="true"
          className="size-3.5 flex-none rounded-xs border border-warning-soft-border bg-warning-soft inset-shadow-[3px_0_0_var(--warning-strong-text)]"
        />
        {differenceText(lines.filter(({ note }) => note).length)}
      </p>
      <div className="flex-none overflow-hidden rounded-xl border border-surface-border">
        <div
          aria-hidden="true"
          className={cn(
            'grid bg-surface-raised text-label max-md:hidden',
            COLUMNS,
          )}
        >
          <span className={HEAD}>Passo</span>
          <span className={HEAD}>
            Da clínica
            <span className="text-xs font-normal text-subtle">
              {stepsText(clinic.steps.length)} · de {date}
            </span>
          </span>
          <span className={HEAD}>
            De {name}
            <span className="text-xs font-normal text-subtle">
              {versionText(version, dateOf)}
            </span>
          </span>
        </div>
        <ol aria-label="Protocolo da clínica e a versão, passo a passo">
          {lines.map((line, index) => (
            <Line
              key={index}
              line={line}
              number={index + 1}
              date={date}
              name={name}
            />
          ))}
        </ol>
      </div>
      {open && pageGuard}
    </Modal>
  );
}

function EditWindow({
  open,
  onClose,
  serviceName,
  person,
  version,
  clinic,
  onSave,
  onSame,
  pageGuard,
  onBack,
}: VersionDialogProps & { onBack: () => void }) {
  const editor = useStepsEditor({
    saved: version.steps,
    emptyProblem: 'A versão precisa de pelo menos um passo.',
    onSave: (next) => onSave(next, clinic.updatedAt),
    onSame,
  });
  const { steps, dirty, saving, problem } = editor;
  const name = shortName(person.displayName);
  const notes = steps.map((_, index) => stepNote(steps, index, clinic.steps));
  const missing = missingSteps(steps, clinic.steps);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Editar a versão de ${person.displayName}`}
      subtitle={`${serviceName} · os passos marcados são diferentes do protocolo da clínica.`}
      width={720}
      dirty={dirty}
      busy={saving}
      footer={
        <>
          {dirty ? (
            <ModalCancel busy={saving} />
          ) : (
            <Button variant="secondary" disabled={saving} onClick={onBack}>
              Voltar para a comparação
            </Button>
          )}
          <Button
            loading={saving}
            loadingText="Salvando..."
            onClick={() => void editor.submit()}
          >
            Salvar a versão de {name}
          </Button>
        </>
      }
    >
      <p className="text-[13px] text-label">
        {differenceText(notes.filter(Boolean).length)}
      </p>
      <StepsEditor
        editor={editor}
        emptyText="Nenhum passo. A versão precisa de pelo menos um."
        noteOf={(index) => {
          const note = notes[index];
          return (
            note && (
              <span className="flex flex-col items-start gap-1 text-xs leading-[1.45] wrap-anywhere text-warning-soft-text">
                <StatusTag
                  tone="warning"
                  className="dark:inset-ring dark:inset-ring-warning-soft-border"
                >
                  {note.label}
                </StatusTag>
                {note.clinic && `Na clínica: ${note.clinic}`}
              </span>
            )
          );
        }}
      />
      {missing.length > 0 && (
        <div className="rounded-xl border border-dashed border-input-border px-3 py-2.5 text-[13px] leading-[1.45] text-label">
          <strong className="font-semibold">
            Passos da clínica que esta versão não tem
          </strong>
          <ul className="mt-1 flex flex-col gap-1 wrap-anywhere">
            {missing.map(({ number, text }) => (
              <li key={number}>
                Passo {number}: {text}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-[13px] text-subtle">
        No atendimento de {name}, continua abrindo esta versão. A mudança fica
        na auditoria.
      </p>
      {problem && <Notice tone="error">{problem}</Notice>}
      {open && !dirty && !saving && pageGuard}
    </Modal>
  );
}

/** A versão de uma pessoa, ao lado da clínica, e a edição dela por um dono. */
export function VersionDialog(props: VersionDialogProps) {
  const [editing, setEditing] = useState(false);
  // Ao salvar, a resposta chega antes de a janela fechar: fica a de quando abriu.
  const [{ version, clinic }] = useState({
    version: props.version,
    clinic: props.clinic,
  });
  const shared = { ...props, version, clinic };
  return editing ? (
    <EditWindow {...shared} onBack={() => setEditing(false)} />
  ) : (
    <CompareWindow {...shared} onEdit={() => setEditing(true)} />
  );
}

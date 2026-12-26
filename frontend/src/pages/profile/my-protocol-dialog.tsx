import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { StepsEditor } from '@/components/protocol/steps-editor';
import { useStepsEditor } from '@/hooks/use-steps-editor';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { StepList } from '@/components/ui/step-list';
import { ApiError, errorMessage, isSessionOver } from '@/lib/api/api-error';
import { myProfessionalApi } from '@/lib/professionals/professionals-api';
import type {
  ClinicProtocol,
  MyProfessionalView,
  MyProtocol,
  OwnProtocol,
} from '@/lib/professionals/professionals-api';
import { useSaveMyProfessional } from '@/lib/professionals/use-professionals';
import { stepsText } from '@/lib/services/protocol';
import {
  changesText,
  clinicChanges,
  missingText,
} from '@/lib/services/protocol-diff';
import type { ClinicStep } from '@/lib/services/protocol-diff';
import type { ProtocolStep } from '@/lib/services/services-api';
import { cn } from '@/lib/utils';

/** Comparar, escrever a primeira, editar, ver o da clínica ou voltar a ele. */
export type ProtocolWindow = 'compare' | 'write' | 'edit' | 'see' | 'drop';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  name: string;
  serviceId: string;
  clinic: ClinicProtocol;
  own: OwnProtocol | null;
  dateOf: (at: string) => string;
  /** Salvou: fecha e diz o que aconteceu. */
  onDone: (message: string) => void;
}

const StepNumber = ({ children }: { children: number }) => (
  <span
    aria-hidden="true"
    className="flex size-6 flex-none items-center justify-center rounded-full bg-tag-neutral-bg text-xs font-semibold text-tag-neutral-text"
  >
    {children}
  </span>
);

const text =
  'min-w-0 flex-1 pt-0.5 leading-[1.45] wrap-anywhere whitespace-pre-line';

const Steps = ({ steps, label }: { steps: ProtocolStep[]; label: string }) => (
  <ol aria-label={label} className="flex flex-col gap-2.5">
    {steps.map((step, index) => (
      <li key={index} className="flex items-start gap-2.5 text-sm">
        <StepNumber>{index + 1}</StepNumber>
        <span className={text}>{step.text}</span>
      </li>
    ))}
  </ol>
);

const authorOf = ({ updatedByName }: ClinicProtocol) =>
  updatedByName ? ` por ${updatedByName}` : '';

const Side = ({
  title,
  subtitle,
  mine,
  children,
}: {
  title: string;
  subtitle: string;
  mine?: boolean;
  children: ReactNode;
}) => (
  <section
    aria-label={title}
    className={cn(
      'min-w-0 overflow-hidden rounded-xl border',
      mine ? 'border-info-soft-border' : 'border-surface-border',
    )}
  >
    <div
      className={cn(
        'flex flex-col gap-0.5 border-b px-3 py-2.5',
        mine
          ? 'border-info-soft-border bg-info-soft'
          : 'border-surface-border bg-surface-raised',
      )}
    >
      <h3 className="text-sm leading-[1.4] font-semibold">{title}</h3>
      <span className="text-xs wrap-anywhere text-subtle">{subtitle}</span>
    </div>
    {children}
  </section>
);

const MARKS = {
  changed: { tone: 'warning', label: 'Mudou em' },
  new: { tone: 'success', label: 'Novo em' },
} as const;

const ClinicSteps = ({ steps, day }: { steps: ClinicStep[]; day: string }) => (
  <ol className="flex flex-col gap-0.5 p-2">
    {steps.map(({ id, text: content, mark, before }, index) => (
      <li
        key={id}
        className={cn(
          'flex items-start gap-2 rounded-lg px-2 py-[7px] text-[13px]',
          mark === 'changed' &&
            'bg-warning-soft inset-ring inset-ring-warning-soft-border',
          mark === 'new' &&
            'bg-success-soft inset-ring inset-ring-success-soft-border',
        )}
      >
        <StepNumber>{index + 1}</StepNumber>
        <span className={cn(text, 'flex flex-col items-start gap-1')}>
          <span>{content}</span>
          {mark && (
            <StatusTag
              tone={MARKS[mark].tone}
              className="dark:inset-ring dark:inset-ring-current/30"
            >
              {MARKS[mark].label} {day}
            </StatusTag>
          )}
          {before && (
            <span className="text-xs text-warning-soft-text">
              Antes: {before}
            </span>
          )}
        </span>
      </li>
    ))}
  </ol>
);

/** Uma ação da janela que salva: o que está rodando e o que falhou. */
function useRun(onDone: (message: string) => void, onStale?: () => void) {
  const save = useSaveMyProfessional();
  const [running, setRunning] = useState(false);
  const [failure, setFailure] = useState('');
  const run = async (
    action: () => Promise<MyProfessionalView>,
    message: string,
  ) => {
    if (running) return;
    setRunning(true);
    setFailure('');
    try {
      await save(action);
      onDone(message);
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
      if (error instanceof ApiError && error.code === 'CONFLICT') onStale?.();
    } finally {
      setRunning(false);
    }
  };
  return { running, failure, run };
}

function CompareWindow({
  own,
  onEdit,
  onDrop,
  onStale,
  ...props
}: DialogProps & {
  own: OwnProtocol;
  /** A clínica mudou o protocolo com a janela aberta. */
  onStale: () => void;
  onEdit: () => void;
  onDrop: () => void;
}) {
  const { open, onClose, name, serviceId, clinic, dateOf, onDone } = props;
  const { running, failure, run } = useRun(onDone, onStale);
  const changes = clinicChanges(clinic, own);
  const { steps, removed, changed, added } = changes;
  const { isOutdated } = own;
  const date = dateOf(clinic.updatedAt);
  const day = date.slice(0, 5);
  const missing = missingText(changes, own.steps);
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Comparar as versões"
      title={name}
      width={880}
      busy={running}
      footer={
        <>
          <WriteButton
            variant="link"
            disabled={running}
            className="mr-auto text-error-text underline"
            onClick={onDrop}
          >
            Voltar a usar o da clínica
          </WriteButton>
          <WriteButton
            variant="secondary"
            icon="pencil"
            disabled={running}
            onClick={onEdit}
          >
            Editar a minha
          </WriteButton>
          {isOutdated && (
            <WriteButton
              icon={running ? undefined : 'check'}
              loading={running}
              loadingText="Salvando..."
              onClick={() =>
                void run(
                  () =>
                    myProfessionalApi.checkProtocol(
                      serviceId,
                      clinic.updatedAt,
                    ),
                  `Versão conferida. Em ${name}, você continua usando a sua.`,
                )
              }
            >
              Marcar como conferida
            </WriteButton>
          )}
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <p className="text-sm leading-normal text-nav-text">
        {isOutdated
          ? `${clinic.updatedByName ?? 'A clínica'} mudou o protocolo da clínica em ${date}, depois da sua versão. Veja o que mudou e decida se a sua precisa mudar também.`
          : 'O protocolo da clínica e a sua versão, lado a lado. No atendimento, o “Ver protocolo” abre a sua.'}
      </p>
      {isOutdated && changed.length + added.length === 0 && (
        <Notice tone="warning">A clínica {changesText(changes)}.</Notice>
      )}
      {changed.length + added.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-subtle">No protocolo da clínica:</span>
          {changed.length > 0 && (
            <StatusTag tone="warning">Mudou em {day}</StatusTag>
          )}
          {added.length > 0 && (
            <StatusTag tone="success">Novo em {day}</StatusTag>
          )}
        </div>
      )}
      <div className="grid flex-none items-start gap-3 md:grid-cols-2">
        <Side
          title={`Da clínica (${date})`}
          subtitle={[stepsText(steps.length), clinic.updatedByName]
            .filter(Boolean)
            .join(' · ')}
        >
          <ClinicSteps steps={steps} day={day} />
          {removed.length > 0 && (
            <div className="mx-2 mb-2 rounded-lg border border-dashed border-input-border px-2.5 py-2 text-xs leading-[1.45] wrap-anywhere text-subtle">
              A clínica tirou:{' '}
              {removed.map(({ id, text: content }) => (
                <s key={id} className="block">
                  {content}
                </s>
              ))}
            </div>
          )}
        </Side>
        <Side
          mine
          title={`Minha versão (${dateOf(own.updatedAt)})`}
          subtitle={`${stepsText(own.steps.length)} · é a que abre no atendimento`}
        >
          <ol className="flex flex-col gap-0.5 p-2">
            {own.steps.map(({ id, text: content }, index) => (
              <li
                key={id}
                className="flex items-start gap-2 px-2 py-[7px] text-[13px]"
              >
                <StepNumber>{index + 1}</StepNumber>
                <span className={text}>{content}</span>
              </li>
            ))}
          </ol>
          {missing && (
            <p className="mx-2 mb-2 rounded-lg border border-dashed border-input-border px-2.5 py-2 text-xs leading-[1.45] text-subtle">
              {missing}
            </p>
          )}
        </Side>
      </div>
      {isOutdated && (
        <p className="text-xs leading-normal text-subtle">
          “Marcar como conferida” mantém a sua versão e tira a marca de “a
          clínica mudou”.
        </p>
      )}
    </Modal>
  );
}

const STAGES = ['Ponto de partida', 'Editar os passos'];

/** Escrever a primeira versão, em duas etapas, ou editar a que já existe. */
function WriteWindow({
  isNew,
  onCompare,
  ...props
}: DialogProps & { isNew: boolean; onCompare: () => void }) {
  const { open, onClose, name, serviceId, clinic, own, dateOf, onDone } = props;
  const save = useSaveMyProfessional();
  const [stage, setStage] = useState(isNew ? 0 : 1);
  const stageRef = useRef<HTMLDivElement>(null);
  const shownStage = useRef(stage);
  // O botão clicado some com a etapa: o foco vai para o conteúdo da nova.
  useEffect(() => {
    if (shownStage.current === stage) return;
    shownStage.current = stage;
    stageRef.current?.focus();
  }, [stage]);
  const editor = useStepsEditor({
    // A cópia nasce sem os ids: os passos dela são outros.
    saved: own?.steps ?? clinic.steps.map((step) => ({ text: step.text })),
    emptyProblem: 'O protocolo precisa de pelo menos um passo.',
    onSave: async (steps) => {
      await save(() =>
        myProfessionalApi.saveProtocol(serviceId, steps, clinic.updatedAt),
      );
      onDone(
        `Sua versão de ${name} foi salva. No atendimento, o “Ver protocolo” abre ela.`,
      );
    },
  });
  const { dirty, saving, problem, steps } = editor;
  const date = dateOf(clinic.updatedAt);
  const isStart = isNew && stage === 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={isNew ? `Etapa ${stage + 1} de 2` : 'Editar a minha versão'}
      title={isNew ? `Minha versão · ${name}` : name}
      width={640}
      dirty={dirty}
      busy={saving}
      footer={
        isStart ? (
          <>
            <ModalCancel />
            <Button key="continuar" onClick={() => setStage(1)}>
              Continuar com a cópia
            </Button>
          </>
        ) : (
          <>
            {isNew ? (
              <Button
                variant="secondary"
                aria-disabled={saving || undefined}
                onClick={() => !saving && setStage(0)}
              >
                Voltar
              </Button>
            ) : (
              <ModalCancel busy={saving} />
            )}
            <Button
              key="salvar"
              loading={saving}
              loadingText="Salvando..."
              onClick={() => void editor.submit()}
            >
              Salvar a minha versão
            </Button>
          </>
        )
      }
    >
      <div
        ref={stageRef}
        tabIndex={-1}
        className="flex flex-none flex-col gap-3.5 outline-none"
      >
        {isNew && <StepList label="Etapas" steps={STAGES} current={stage} />}
        {isStart ? (
          <>
            <p className="text-sm leading-normal text-nav-text">
              Você começa com uma cópia do protocolo da clínica e muda o que
              quiser na próxima etapa. O protocolo da clínica não muda.
            </p>
            <div className="flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-raised px-4 py-3.5">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-semibold">
                  Ponto de partida: o protocolo da clínica
                </h3>
                <span className="text-xs wrap-anywhere text-subtle">
                  Atualizado em {date}
                  {authorOf(clinic)} · {stepsText(clinic.steps.length)}
                </span>
              </div>
              <Steps
                steps={clinic.steps}
                label="Passos do protocolo da clínica"
              />
            </div>
          </>
        ) : (
          <>
            {own?.isOutdated && (
              <Notice tone="warning">
                A clínica {changesText(clinicChanges(clinic, own))} em {date}.{' '}
                {!dirty && (
                  <button
                    type="button"
                    onClick={onCompare}
                    className="font-medium text-link underline max-md:min-h-11"
                  >
                    Ver a comparação
                  </button>
                )}
              </Notice>
            )}
            <p className="text-sm leading-normal text-nav-text">
              {isNew
                ? `Começa com uma cópia do protocolo da clínica, de ${date}. Mude o que quiser: o da clínica não muda.`
                : 'Só vale para você. O protocolo da clínica não muda.'}
            </p>
            <StepsEditor
              editor={editor}
              emptyText="Nenhum passo. A versão precisa de pelo menos um."
            />
            <p className="text-xs text-subtle">
              {stepsText(steps.length)} · Toda mudança fica na auditoria.
            </p>
          </>
        )}
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
    </Modal>
  );
}

function SeeWindow({
  open,
  onClose,
  name,
  clinic,
  dateOf,
  onWrite,
}: DialogProps & { onWrite: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow="Protocolo da clínica"
      title={name}
      width={600}
      footer={
        <>
          <ModalCancel>Fechar</ModalCancel>
          <WriteButton onClick={onWrite}>Escrever a minha versão</WriteButton>
        </>
      }
    >
      <div className="flex flex-col items-start gap-1.5">
        <StatusTag>Usa o da clínica</StatusTag>
        <span className="text-[13px] wrap-anywhere text-subtle">
          Atualizado em {dateOf(clinic.updatedAt)}
          {authorOf(clinic)} · {stepsText(clinic.steps.length)}
        </span>
      </div>
      <Steps steps={clinic.steps} label="Passos do protocolo da clínica" />
    </Modal>
  );
}

function DropWindow({ open, onClose, name, serviceId, onDone }: DialogProps) {
  const { running, failure, run } = useRun(onDone);
  return (
    <Modal
      open={open}
      onClose={onClose}
      eyebrow={name}
      title="Voltar a usar o da clínica?"
      width={480}
      busy={running}
      footer={
        <>
          <ModalCancel busy={running} />
          <Button
            variant="danger"
            loading={running}
            loadingText="Apagando..."
            onClick={() =>
              void run(
                () => myProfessionalApi.removeProtocol(serviceId),
                `Sua versão de ${name} foi apagada. No atendimento, abre o protocolo da clínica.`,
              )
            }
          >
            Apagar a minha versão
          </Button>
        </>
      }
    >
      {failure && <Notice tone="error">{failure}</Notice>}
      <p className="text-sm leading-normal wrap-anywhere">
        A sua versão de {name} será apagada. No atendimento, o “Ver protocolo”
        passa a abrir o protocolo da clínica. A mudança fica na auditoria.
      </p>
    </Modal>
  );
}

/** As janelas de um protocolo, no Meu perfil. Uma leva à outra. */
export function MyProtocolDialog({
  start,
  latest,
  ...props
}: DialogProps & {
  start: ProtocolWindow;
  /** O que a tela tem agora, para trocar o da janela depois de uma recusa. */
  latest: MyProtocol | null;
}) {
  const [current, setCurrent] = useState(start);
  // Ao salvar, a resposta chega antes de a janela fechar: fica o de quando abriu.
  const [{ own, clinic }, setShown] = useState({
    own: props.own,
    clinic: props.clinic,
  });
  const [isStale, setIsStale] = useState(false);
  if (
    isStale &&
    latest?.clinic &&
    latest.clinic.updatedAt !== clinic.updatedAt
  ) {
    setShown({ own: latest.own, clinic: latest.clinic });
    setIsStale(false);
  }
  const shared = { ...props, own, clinic };
  if (current === 'drop') return <DropWindow {...shared} />;
  if (current === 'see') {
    return <SeeWindow {...shared} onWrite={() => setCurrent('write')} />;
  }
  if (current === 'compare' && own) {
    return (
      <CompareWindow
        {...shared}
        own={own}
        onStale={() => setIsStale(true)}
        onEdit={() => setCurrent('edit')}
        onDrop={() => setCurrent('drop')}
      />
    );
  }
  return (
    <WriteWindow
      {...shared}
      isNew={own === null}
      onCompare={() => setCurrent('compare')}
    />
  );
}

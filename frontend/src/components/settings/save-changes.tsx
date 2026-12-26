import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { CHECK } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useNotify } from '@/hooks/use-notify';
import { useToastLift } from '@/hooks/use-toast-lift';
import { errorMessage } from '@/lib/api/api-error';
import type { SettingsChange } from '@/lib/clinic-settings/settings-change';
import { cn } from '@/lib/utils';

/** Espera a janela fechar e devolver o foco. */
const FOCUS_WAIT_MS = 300;

/** A barra some com o botão clicado: o foco vai para o conteúdo da tela. */
function useFocusAfterBar() {
  useEffect(
    () => () => {
      setTimeout(() => {
        const { activeElement } = document;
        if (activeElement && activeElement !== document.body) return;
        document.getElementById('conteudo')?.focus({ preventScroll: true });
      }, FOCUS_WAIT_MS);
    },
    [],
  );
}

function UnsavedBar({
  status,
  blocked,
  onDiscard,
  onReview,
}: {
  status: string;
  blocked: string;
  onDiscard: () => void;
  onReview: () => void;
}) {
  const ref = useToastLift();
  useFocusAfterBar();
  return (
    <div
      ref={ref}
      role="region"
      aria-label="Alterações não salvas"
      className="sticky bottom-[76px] z-10 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-2xl bg-surface-inverse px-4 py-3 text-toast-foreground max-[359px]:px-3 shadow-toast md:bottom-3"
    >
      <Icon name="alert" strokeWidth={2} className="text-[#fdb022]" />
      <p className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5 text-sm">
        <span>
          <strong role="status" className="font-semibold">
            {status}
          </strong>
          <span className="max-md:hidden">
            {' '}
            · antes de salvar, veja o que muda
          </span>
        </span>
        {blocked && <span className="text-[#fecdca]">{blocked}</span>}
      </p>
      <div className="flex gap-2.5 max-md:w-full">
        <button
          type="button"
          onClick={onDiscard}
          className="h-11 rounded-lg border border-toast-foreground/40 px-3.5 max-[359px]:px-2.5 text-sm font-medium outline-offset-2 hover:bg-white/10 focus-visible:outline-toast-action md:h-[38px]"
        >
          Descartar
        </button>
        <WriteButton
          size="md"
          disabled={blocked !== ''}
          onClick={onReview}
          className="focus-visible:outline-toast-action max-md:h-11 max-md:flex-1 max-[359px]:px-2"
        >
          Ver o que muda e salvar
        </WriteButton>
      </div>
    </div>
  );
}

const ChangeRow = ({
  change: { label, from, to },
}: {
  change: SettingsChange;
}) => (
  <li className="grid items-center gap-x-2.5 gap-y-1 border-t border-overlay-divider px-3 py-2.5 text-sm first:border-t-0 max-md:grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_16px_minmax(0,1fr)]">
    <span className="font-medium wrap-anywhere max-md:col-span-3">{label}</span>
    <span className="wrap-anywhere text-subtle">
      <span className="sr-only">Antes: </span>
      <s>{from}</s>
    </span>
    <Icon name="arrowRight" size={16} strokeWidth={2} />
    <span className="font-medium wrap-anywhere text-success-text">
      <span className="sr-only">Depois: </span>
      {to}
    </span>
  </li>
);

interface Review {
  changes: SettingsChange[];
  effects: string[];
  acknowledge: string;
}

interface SaveChangesProps extends Review {
  /** O que impede de salvar agora, ou vazio. */
  blocked?: string;
  /** Algo a mais na janela, depois do que acontece. */
  extra?: ReactNode;
  /** Confere a tela antes de abrir a janela. Com `false`, ela não abre. */
  onReview?: () => Promise<boolean>;
  /**
   * Grava. A falha aparece na janela. Com `false`, a tela já mostra o que
   * corrigir, e a janela fecha.
   */
  onSave: () => Promise<boolean>;
  savedMessage: string;
  onDiscard: () => void;
  /**
   * Algo que ainda não existe: a barra aparece desde o começo. São o texto dela
   * e o título da janela.
   */
  creating?: { status: string; title: string };
  /** Se há algo a perder ao sair. Sem ela, é ter uma mudança. */
  dirty?: boolean;
  /** Outra janela da tela está aberta e cuida da pergunta de quem sai. */
  paused?: boolean;
}

/**
 * O fim de uma tela de Configurações: a barra enquanto há algo não salvo, a
 * janela com o antes e o depois, e a pergunta de quem sai sem salvar. O
 * `acknowledge` é a frase que a pessoa precisa marcar antes de salvar, ou vazio.
 */
export function SaveChanges({
  changes,
  effects,
  acknowledge,
  blocked = '',
  extra,
  onReview,
  onSave,
  savedMessage,
  onDiscard,
  creating,
  dirty = changes.length > 0,
  paused = false,
}: SaveChangesProps) {
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState('');
  /** Uma cópia, para a janela não esvaziar enquanto fecha. */
  const [review, setReview] = useState<Review>({
    changes: [],
    effects: [],
    acknowledge: '',
  });

  const start = async () => {
    if (onReview && !(await onReview())) return;
    setReview({ changes, effects, acknowledge });
    setAgreed(false);
    setProblem('');
    setOpen(true);
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setProblem('');
    try {
      const saved = await onSave();
      setOpen(false);
      if (saved) notify.success(savedMessage);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };
  // Só cabe uma pergunta por vez. Salvando, a da janela segura o Voltar.
  const guard = dirty && !saving && (
    <UnsavedGuard
      asking={false}
      busy={false}
      onDiscard={onDiscard}
      onKeepEditing={() => undefined}
    />
  );

  return (
    <>
      {(changes.length > 0 || creating) && (
        <UnsavedBar
          status={
            creating?.status ??
            (changes.length === 1
              ? '1 alteração não salva'
              : `${changes.length} alterações não salvas`)
          }
          blocked={blocked}
          onDiscard={() => {
            onDiscard();
            notify.info('Alterações descartadas.');
          }}
          onReview={() => void start()}
        />
      )}
      {!open && !paused && guard}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={creating?.title ?? 'Antes de salvar, veja o que muda'}
        width={620}
        busy={saving}
        footer={
          <>
            <Button
              variant="secondary"
              aria-disabled={saving || undefined}
              onClick={() => !saving && setOpen(false)}
            >
              Voltar e revisar
            </Button>
            <Button
              disabled={review.acknowledge !== '' && !agreed}
              loading={saving}
              loadingText="Salvando..."
              onClick={() => void save()}
            >
              Salvar
            </Button>
          </>
        }
      >
        {problem && <Notice tone="error">{problem}</Notice>}
        <ul className="flex flex-none flex-col rounded-xl border border-surface-border">
          {review.changes.map((change, index) => (
            <ChangeRow key={index} change={change} />
          ))}
        </ul>
        {review.effects.length > 0 && (
          <div className="flex flex-col gap-2 text-sm">
            <h3 className="font-semibold">O que acontece depois</h3>
            <ul className="flex list-disc flex-col gap-1.5 pl-[18px] leading-[1.45]">
              {review.effects.map((effect) => (
                <li key={effect} className="wrap-anywhere">
                  {effect}
                </li>
              ))}
            </ul>
          </div>
        )}
        {extra}
        {review.acknowledge && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-error-soft-border bg-error-soft px-3 py-2.5 text-sm text-error-soft-text">
            <input
              type="checkbox"
              checked={agreed}
              disabled={saving}
              onChange={({ target }) => setAgreed(target.checked)}
              className={cn(CHECK, 'accent-button-danger')}
            />
            <span className="min-w-0 wrap-anywhere">{review.acknowledge}</span>
          </label>
        )}
        <p className="text-[13px] text-subtle">
          A mudança fica na auditoria, com quem fez, quando, o antes e o depois.
          O que já foi calculado não muda.
        </p>
        {open && guard}
      </Modal>
    </>
  );
}

import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { stepsText } from '@/lib/services/protocol';
import type { ProtocolStep } from '@/lib/services/services-api';
import { StepsList } from './protocol-dialog';

/** Os passos que a profissional consulta no atendimento. */
export function ProtocolCard({
  steps,
  updated,
  locked,
  onEdit,
}: {
  steps: ProtocolStep[];
  /** "Atualizado em 02/12/2026 por Ana Lima", depois de salvo. */
  updated: string;
  /** Por que ainda não dá para escrever, ou vazio. */
  locked: string;
  onEdit: (startAdding: boolean) => void;
}) {
  const isEmpty = steps.length === 0;
  return (
    <SectionCard
      icon="clipboard"
      title="Protocolo"
      subtitle='Os passos que a profissional consulta no atendimento, em "Ver protocolo". A recepção não vê.'
      actionBelow
      action={
        !isEmpty && (
          <WriteButton
            id="editar-protocolo"
            variant="secondary"
            icon="pencil"
            disabled={locked !== ''}
            className="max-md:h-11 max-md:w-full"
            onClick={() => onEdit(false)}
          >
            Editar protocolo
          </WriteButton>
        )
      }
    >
      {locked && <Notice>{locked}</Notice>}
      {isEmpty ? (
        <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed border-input-border bg-surface-raised px-4 py-6 text-center">
          <span className="text-[15px] font-semibold">Nenhum passo ainda</span>
          <span className="max-w-[560px] text-[13px] leading-[1.45] text-subtle">
            Escreva os passos na ordem em que a profissional faz. Ela consulta
            no atendimento, sem sair da evolução.
          </span>
          <WriteButton
            variant="secondary"
            icon="plus"
            disabled={locked !== ''}
            className="mt-1 max-md:h-11"
            onClick={() => onEdit(true)}
          >
            Adicionar o primeiro passo
          </WriteButton>
        </div>
      ) : (
        <div className="flex flex-col gap-3 rounded-[14px] border border-surface-border bg-surface-raised px-3 py-3.5 md:px-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-[15px] font-semibold">Protocolo da clínica</h3>
            <span className="text-[13px] text-subtle">
              {[stepsText(steps.length), updated].filter(Boolean).join(' · ')}
            </span>
          </div>
          <StepsList steps={steps} />
        </div>
      )}
    </SectionCard>
  );
}

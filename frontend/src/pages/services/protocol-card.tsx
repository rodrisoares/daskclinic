import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { ProfessionalPill } from '@/components/professionals/professional-avatar';
import { StepsList } from '@/components/protocol/steps-editor';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/icon';
import { StatusTag } from '@/components/ui/status-tag';
import { stepsText } from '@/lib/services/protocol';
import type {
  ProtocolStep,
  ServicePerformer,
} from '@/lib/services/services-api';
import { cn } from '@/lib/utils';
import { versionText } from '@/lib/services/protocol-diff';

/** Quem realiza o serviço, com a versão própria ou a da clínica. */
function Versions({
  people,
  dateOf,
  onOpen,
}: {
  people: ServicePerformer[];
  dateOf: (at: string) => string;
  onOpen: (person: ServicePerformer) => void;
}) {
  return (
    <div className="flex flex-col gap-2.5 border-t border-surface-border pt-3.5">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-[15px] font-semibold">Versões de quem atende</h3>
        <p className="text-xs leading-[1.4] text-subtle">
          Cada profissional pode ter a sua, escrita no Meu perfil a partir de
          uma cópia deste protocolo. No atendimento, abre a versão própria. Você
          pode ver e editar.
        </p>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-3.5">
        {people.map((person) => {
          const { version } = person;
          return (
            <li
              key={person.id}
              className={cn(
                'flex min-w-0 flex-col items-start gap-2.5 rounded-[14px] border px-4 py-3.5',
                version?.isOutdated
                  ? 'border-warning-soft-border'
                  : 'border-surface-border',
              )}
            >
              <ProfessionalPill professional={person} />
              <StatusTag
                className="rounded-xl whitespace-normal"
                tone={
                  version
                    ? version.isOutdated
                      ? 'warning'
                      : 'info'
                    : 'neutral'
                }
              >
                {version
                  ? `Versão própria${version.isOutdated ? ' · a clínica mudou depois' : ''}`
                  : 'Usa o da clínica'}
              </StatusTag>
              <span className="text-[13px] leading-[1.45] text-subtle">
                {version
                  ? versionText(version, dateOf)
                  : 'No atendimento, abre o protocolo da clínica.'}
              </span>
              {version?.isOutdated && (
                <span className="flex items-start gap-1.5 text-[13px] leading-[1.45] text-warning-soft-text">
                  <Icon
                    name="bell"
                    size={16}
                    strokeWidth={2}
                    className="mt-px"
                  />
                  Ainda não conferida
                </span>
              )}
              {version && (
                <Button
                  variant="secondary"
                  className="mt-auto max-md:h-11"
                  onClick={() => onOpen(person)}
                >
                  <Icon name="eye" strokeWidth={2} />
                  Ver versão
                  <span className="sr-only"> de {person.displayName}</span>
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Os passos que a profissional consulta no atendimento. */
export function ProtocolCard({
  steps,
  updated,
  locked,
  onEdit,
  people,
  dateOf,
  onOpenVersion,
}: {
  steps: ProtocolStep[];
  /** "Atualizado em 02/12/2026 por Ana Lima", depois de salvo. */
  updated: string;
  /** Por que ainda não dá para escrever, ou vazio. */
  locked: string;
  onEdit: (startAdding: boolean) => void;
  /** Quem realiza o serviço salvo. Vazio num serviço novo. */
  people: ServicePerformer[];
  dateOf: (at: string) => string;
  onOpenVersion: (person: ServicePerformer) => void;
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
      {!isEmpty && !locked && people.length > 0 && (
        <>
          <Notice>
            Quando você muda o protocolo, quem tem versão própria recebe um
            aviso para conferir a sua. Toda mudança fica na auditoria.
          </Notice>
          <Versions people={people} dateOf={dateOf} onOpen={onOpenVersion} />
        </>
      )}
    </SectionCard>
  );
}

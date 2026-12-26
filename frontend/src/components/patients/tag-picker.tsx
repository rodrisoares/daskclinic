import { useId, useState } from 'react';
import { CONTROL } from '@/components/form/control-styles';
import { FieldError } from '@/components/form/field';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import { ApiError, errorMessage, isSessionOver } from '@/lib/api/api-error';
import { usePatientAccess } from '@/lib/patients/patient-access';
import { LIMITS } from '@/lib/patients/patient-form';
import { patientsText } from '@/lib/patients/patient-texts';
import { patientsApi } from '@/lib/patients/patients-api';
import type { TagWithCount } from '@/lib/patients/patients-api';
import { usePatientActions } from '@/lib/patients/use-patients';
import { cn } from '@/lib/utils';
import { ChoiceChip, ChoiceGroup } from './choice-chips';

const TOO_MANY = `Use até ${LIMITS.tagsPerPatient} etiquetas por paciente.`;

/** O texto da recusa, do campo ou do pedido inteiro. */
const problemOf = (error: unknown): string =>
  isSessionOver(error)
    ? ''
    : (error instanceof ApiError && error.fields.name) || errorMessage(error);

/** O nome de uma etiqueta, nova ou que já existe. */
function TagNameField({
  label,
  initial = '',
  confirmLabel,
  onSave,
  onCancel,
}: {
  label: string;
  initial?: string;
  confirmLabel: string;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  const id = useId();
  const [name, setName] = useState(initial);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (busy) return;
    if (!name.trim()) {
      setProblem('Escreva o nome da etiqueta.');
      return;
    }
    if (name.trim() === initial) {
      onCancel();
      return;
    }
    setBusy(true);
    try {
      await onSave(name.trim());
    } catch (error) {
      setProblem(problemOf(error));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 basis-full flex-col gap-1.5">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <input
          aria-label={label}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? id : undefined}
          autoFocus
          autoComplete="off"
          value={name}
          maxLength={LIMITS.tagName}
          onChange={(event) => {
            setName(event.target.value);
            setProblem('');
          }}
          onKeyDown={(event) => {
            // O Enter e o Esc são deste campo, e não da janela.
            if (event.key === 'Enter') {
              event.preventDefault();
              void save();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              onCancel();
            }
          }}
          className={cn(CONTROL, 'min-w-0 flex-[1_1_180px] md:max-w-[260px]')}
        />
        <Button size="md" loading={busy} onClick={() => void save()}>
          {confirmLabel}
        </Button>
        <Button variant="secondary" size="md" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      <FieldError id={id} message={problem || undefined} />
    </div>
  );
}

/**
 * As etiquetas de um paciente. Quem cadastra cria outra ali mesmo; os donos
 * também renomeiam e apagam.
 */
export function TagPicker({
  tags: given,
  value,
  onChange,
}: {
  tags: readonly TagWithCount[];
  value: string[];
  onChange: (tagIds: string[]) => void;
}) {
  const id = useId();
  const { isOwner } = usePatientAccess();
  const { run } = usePatientActions();
  const notify = useNotify();
  const { confirm, confirmation } = useConfirm();
  // O que uma mudança daqui devolveu vale até a lista de fora chegar.
  const [fresh, setFresh] = useState<readonly TagWithCount[] | null>(null);
  const [isCreating, setCreating] = useState(false);
  const [isManaging, setManaging] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [problem, setProblem] = useState('');
  const tags = fresh ?? given;

  const toggle = (id: string) => {
    if (value.includes(id)) onChange(value.filter((item) => item !== id));
    else if (value.length >= LIMITS.tagsPerPatient) {
      setProblem(TOO_MANY);
      return;
    } else onChange([...value, id]);
    setProblem('');
  };

  const remove = async (tag: TagWithCount) => {
    const agreed = await confirm({
      title: `Apagar a etiqueta "${tag.name}"?`,
      description:
        tag.patients > 0
          ? `Ela sai de ${patientsText(tag.patients)}. Os cadastros continuam como estão.`
          : 'Nenhum paciente tem esta etiqueta.',
      confirmLabel: 'Apagar etiqueta',
      danger: true,
    });
    if (!agreed) return;
    try {
      const { tags: next } = await run(() => patientsApi.deleteTag(tag.id));
      setFresh(next);
      onChange(value.filter((item) => item !== tag.id));
      if (next.length === 0) setManaging(false);
    } catch (error) {
      notify.apiError(error);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ChoiceGroup label="Etiquetas">
        {tags.map((tag) => (
          <ChoiceChip
            key={tag.id}
            on={value.includes(tag.id)}
            onClick={() => toggle(tag.id)}
          >
            {tag.name}
          </ChoiceChip>
        ))}
        {!isCreating && tags.length < LIMITS.tags && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-dashed border-input-border px-3 text-[13px] font-medium text-link max-md:min-h-11"
          >
            <Icon name="plus" size={14} strokeWidth={2.2} />
            Nova etiqueta
          </button>
        )}
        {isCreating && (
          <TagNameField
            label="Nome da nova etiqueta"
            confirmLabel="Criar"
            onCancel={() => setCreating(false)}
            onSave={async (name) => {
              const { tag, tags: next } = await run(() =>
                patientsApi.createTag(name),
              );
              setFresh(next);
              setCreating(false);
              if (value.length < LIMITS.tagsPerPatient) {
                onChange([...value, tag.id]);
              } else setProblem(TOO_MANY);
            }}
          />
        )}
      </ChoiceGroup>
      <FieldError id={id} message={problem || undefined} />
      {isOwner && tags.length > 0 && (
        <Button
          variant="link"
          size="sm"
          aria-expanded={isManaging}
          className="self-start"
          onClick={() => {
            setManaging(!isManaging);
            setRenaming(null);
          }}
        >
          {isManaging ? 'Fechar' : 'Renomear ou apagar etiquetas'}
        </Button>
      )}
      {isManaging && (
        <ul
          aria-label="Etiquetas da clínica"
          className="flex flex-col rounded-xl border border-surface-border"
        >
          {tags.map((tag) => (
            <li
              key={tag.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-overlay-divider px-3 py-1.5 text-sm last:border-b-0"
            >
              {renaming === tag.id ? (
                <TagNameField
                  label={`Novo nome de ${tag.name}`}
                  initial={tag.name}
                  confirmLabel="Salvar nome"
                  onCancel={() => setRenaming(null)}
                  onSave={async (name) => {
                    const { tags: next } = await run(() =>
                      patientsApi.renameTag(tag.id, name),
                    );
                    setFresh(next);
                    setRenaming(null);
                  }}
                />
              ) : (
                <>
                  <span className="min-w-0 flex-1 basis-32 wrap-anywhere">
                    {tag.name}{' '}
                    <span className="text-xs text-subtle">
                      {patientsText(tag.patients)}
                    </span>
                  </span>
                  <Button
                    variant="link"
                    size="sm"
                    className="max-md:h-11"
                    onClick={() => setRenaming(tag.id)}
                  >
                    Renomear<span className="sr-only"> {tag.name}</span>
                  </Button>
                  <Button
                    variant="link"
                    size="sm"
                    className="text-error-text max-md:h-11"
                    onClick={() => void remove(tag)}
                  >
                    Apagar<span className="sr-only"> {tag.name}</span>
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {confirmation}
    </div>
  );
}

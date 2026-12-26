import { useId, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { CONTROL } from '@/components/form/control-styles';
import { FieldError } from '@/components/form/field';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { countText, isSameName } from '@/lib/services/service-texts';
import { servicesApi } from '@/lib/services/services-api';
import type {
  ServiceCategory,
  ServiceListItem,
} from '@/lib/services/services-api';
import { useServiceActions } from '@/lib/services/use-services';
import { cn } from '@/lib/utils';

const MAX_NAME = 40;

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');

/**
 * O segundo clique de um clique duplo. Os botões trocam de lugar ao abrir e ao
 * fechar, e ele cairia no botão que acabou de surgir.
 */
const isRepeat = ({ detail }: MouseEvent) => detail > 1;

/** O que há de errado em cada nome, pela categoria. */
function problemsOf(categories: ServiceCategory[]): Record<string, string> {
  const problems: Record<string, string> = {};
  categories.forEach(({ id, name }, index) => {
    if (name === '') problems[id] = 'Escreva o nome da categoria.';
    else if (name.length > MAX_NAME) {
      problems[id] = `Use até ${MAX_NAME} caracteres.`;
    } else if (
      categories.slice(0, index).some((other) => isSameName(other.name, name))
    ) {
      problems[id] = 'Já existe uma categoria com esse nome.';
    }
  });
  return problems;
}

/** As categorias, com quantos serviços ativos cada uma tem. Só mudam de nome. */
export function CategoriesCard({
  categories,
  services,
}: {
  categories: ServiceCategory[];
  services: ServiceListItem[];
}) {
  const notify = useNotify();
  const { saveCategories } = useServiceActions();
  const baseId = useId();
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const [editing, setEditing] = useState(false);
  /** Ao terminar, o foco volta para o botão. */
  const [wasEditing, setWasEditing] = useState(false);
  /** Só os nomes em que a pessoa mexeu. */
  const [names, setNames] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  /** Cancelou com um nome mudado: a pergunta está aberta. */
  const [asking, setAsking] = useState(false);

  const nameOf = ({ id, name }: ServiceCategory) => names[id] ?? name;
  const next = categories.map((category) => ({
    id: category.id,
    // O que não foi mexido fica como está salvo.
    name: category.id in names ? cleanName(names[category.id]) : category.name,
  }));
  const changed = next.filter(
    ({ name }, index) => name !== categories[index].name,
  );

  const stop = () => {
    setEditing(false);
    setAsking(false);
    setWasEditing(true);
    setNames({});
    setProblems({});
  };
  const cancel = () => {
    if (saving) return;
    if (changed.length > 0) setAsking(true);
    else stop();
  };
  const showProblems = (found: Record<string, string>) => {
    setProblems(found);
    const first = categories.find(({ id }) => found[id]);
    if (first) inputs.current.get(first.id)?.focus();
  };
  const save = async () => {
    if (saving) return;
    const found = problemsOf(next);
    if (Object.keys(found).length > 0) return showProblems(found);
    if (changed.length === 0) return stop();
    setSaving(true);
    try {
      await saveCategories(() => servicesApi.renameCategories(changed));
      stop();
      notify.success('Categorias salvas. A troca de nome fica na auditoria.');
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      if (categories.some(({ id }) => fields[id])) showProblems(fields);
      else notify.apiError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      icon="list"
      title="Categorias"
      subtitle="Agrupam os serviços e escolhem a ficha de avaliação e de evolução de cada atendimento."
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="flex flex-wrap items-center gap-3"
      >
        <ul className="grid min-w-0 flex-1 basis-[560px] grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-2 max-md:basis-full">
          {categories.map((category, index) => {
            const { id, name } = category;
            const active = services.filter(
              (service) => service.categoryId === id && service.isActive,
            ).length;
            const problem = problems[id];
            const errorId = `${baseId}-${id}`;
            return (
              <li
                key={id}
                className="flex min-w-0 flex-col justify-center gap-1 rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5"
              >
                {editing ? (
                  <input
                    ref={(element) => {
                      if (element) inputs.current.set(id, element);
                      else inputs.current.delete(id);
                    }}
                    type="text"
                    autoFocus={index === 0}
                    autoComplete="off"
                    value={nameOf(category)}
                    readOnly={saving}
                    aria-label={`Nome da categoria ${name}`}
                    aria-invalid={problem ? true : undefined}
                    aria-describedby={problem ? errorId : undefined}
                    onChange={({ target }) => {
                      setNames((before) => ({ ...before, [id]: target.value }));
                      setProblems(({ [id]: _solved, ...others }) => others);
                    }}
                    className={cn(CONTROL, 'max-md:h-11 md:h-[34px]')}
                  />
                ) : (
                  <span className="text-sm leading-[1.3] font-medium wrap-anywhere md:py-2">
                    {name}
                  </span>
                )}
                <span className="text-[13px] text-subtle">
                  {countText(active, 'ativo', 'ativos')}
                </span>
                <FieldError id={errorId} message={problem} />
              </li>
            );
          })}
        </ul>
        <div className="flex gap-2.5 max-md:w-full">
          {editing && (
            <Button
              variant="secondary"
              size="sm"
              aria-disabled={saving || undefined}
              className="max-md:h-11 max-md:flex-1"
              onClick={(event) => !isRepeat(event) && cancel()}
            >
              Cancelar
            </Button>
          )}
          <WriteButton
            key={editing ? 'save' : 'edit'}
            type={editing ? 'submit' : 'button'}
            variant="secondary"
            size="sm"
            autoFocus={!editing && wasEditing}
            loading={saving}
            loadingText="Salvando..."
            className="max-md:h-11 max-md:flex-1"
            onClick={(event) => {
              if (isRepeat(event)) event.preventDefault();
              else if (!editing) setEditing(true);
            }}
          >
            {editing ? 'Salvar nomes' : 'Renomear categorias'}
          </WriteButton>
        </div>
      </form>
      {editing && changed.length > 0 && !saving && (
        <UnsavedGuard
          asking={asking}
          busy={false}
          onDiscard={stop}
          onKeepEditing={() => setAsking(false)}
        />
      )}
    </SectionCard>
  );
}

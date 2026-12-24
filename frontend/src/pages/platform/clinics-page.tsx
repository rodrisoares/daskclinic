import { LoadFailure } from '@/components/ui/load-failure';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Sort } from '@/components/data-table/sort';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { SearchFilter, SelectFilter } from '@/components/ui/filter-fields';
import { FilterPills } from '@/components/ui/filter-pills';
import { EmptyState } from '@/components/ui/screen-state';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useDebounced } from '@/hooks/use-debounced';
import { useNow } from '@/hooks/use-now';
import { useSavePreference } from '@/lib/account/use-save-preference';
import { CYCLE_LABELS, optionsOf } from '@/lib/platform/clinic-texts';
import type { AttentionCard } from '@/lib/platform/clinic-texts';
import type { ClinicSort, ClinicsList } from '@/lib/platform/clinics-api';
import {
  filtersToParams,
  hasFilters,
  LIST_STEP,
  NO_FILTERS,
  orderOf,
  ORDERS,
  readFilters,
  toQuery,
} from '@/lib/platform/clinics-filters';
import type { ClinicsFilters, ListOrder } from '@/lib/platform/clinics-filters';
import { CLINICS_PATH, NEW_CLINIC_PATH } from '@/lib/platform/paths';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { useClinics } from '@/lib/platform/use-platform';
import { useSession } from '@/lib/session/session';
import type { ClinicSituation, ListView } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';
import { AttentionSection } from './clinics-attention';
import { clinicHeader } from '@/lib/platform/clinic-texts';
import { LIST_VIEWS } from '@/lib/platform/clinics-filters';
import type { Location } from 'react-router';
import { ClinicCards, ClinicTable } from './clinics-list';
import { PageIntro } from './platform-parts';

const PILLS: { value: '' | ClinicSituation; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'ACTIVE', label: 'Ativas' },
  { value: 'TRIAL', label: 'Em teste' },
  { value: 'PAST_DUE', label: 'Atrasadas' },
  { value: 'READ_ONLY', label: 'Somente leitura' },
  { value: 'BLOCKED', label: 'Bloqueadas' },
  { value: 'CANCELED', label: 'Canceladas' },
];

const CYCLES = [
  { value: '', label: 'Todos os ciclos' },
  ...optionsOf(CYCLE_LABELS),
];

/** A área inteira: só os dados dizem se há algo para agir agora, em cima. */
function LoadingArea() {
  return (
    <>
      <LoadingLabel />
      <Skeleton className="h-[250px] rounded-[14px] md:h-[200px]" />
      <Skeleton className="h-[420px] rounded-[14px] md:h-[140px]" />
      <div className="grid grid-cols-1 gap-3 @min-[640px]:grid-cols-2 @min-[960px]:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <Skeleton key={item} className="h-[262px] rounded-[14px]" />
        ))}
      </div>
    </>
  );
}

const countText = ({ items, total }: ClinicsList) =>
  `Mostrando ${items.length} de ${total} ${total === 1 ? 'clínica' : 'clínicas'}`;

function ClinicsArea() {
  const { session } = useSession();
  const { search } = useLocation();
  const navigate = useNavigate();
  const now = useNow();
  const isSuperAdmin = useIsSuperAdmin();
  const [filters, setFilters] = useState<ClinicsFilters>(() =>
    readFilters(search),
  );
  const [limit, setLimit] = useState(LIST_STEP);
  const [chosenView, setChosenView] = useState<ListView | null>(null);
  const saveView = useSavePreference('clinicsView', () => setChosenView(null));
  const view = chosenView ?? session?.user.clinicsView ?? 'CARDS';
  const listRef = useRef<HTMLElement>(null);

  const typed = useDebounced(filters.search);
  // Limpar a busca vale na hora, sem esperar a pessoa parar de digitar.
  const applied = { ...filters, search: filters.search && typed };
  const params = filtersToParams(applied);

  // Os filtros ficam no endereço: o Voltar de uma clínica traz a mesma lista.
  useEffect(() => {
    if (params === filtersToParams(readFilters(search))) return;
    void navigate(`${CLINICS_PATH}${params && `?${params}`}`, {
      replace: true,
      preventScrollReset: true,
      state: OWN_STATE,
    });
  }, [params, search, navigate]);

  const query = useClinics(toQuery(applied, limit));
  const { data, isPlaceholderData } = query;

  const change = (next: Partial<ClinicsFilters>) => {
    setFilters((before) => ({ ...before, ...next }));
    setLimit(LIST_STEP);
  };
  const pick = (id: AttentionCard['id']) => {
    change({
      ...NO_FILTERS,
      ...(id === 'trials' && { situation: 'TRIAL' }),
      ...(id === 'graces' && { situation: 'PAST_DUE' }),
      ...(id === 'fresh' && ORDERS.newest),
    });
    listRef.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    listRef.current?.focus({ preventScroll: true });
  };

  const order = orderOf(filters);
  const arrow = filters.dir === 'asc' ? '↑' : '↓';
  const orders: { value: ListOrder; label: string; disabled?: boolean }[] = [
    { value: 'action', label: 'O que pede ação primeiro' },
    { value: 'name', label: 'Nome, de A a Z' },
    { value: 'newest', label: 'Mais novas primeiro' },
    {
      value: 'table',
      label:
        order === 'table'
          ? `Pela tabela: ${clinicHeader(filters.sort, isSuperAdmin)} ${arrow}`
          : 'Por uma coluna da tabela',
      disabled: true,
    },
  ];
  const sort: Sort | undefined =
    filters.sort === 'action'
      ? undefined
      : { column: filters.sort, direction: filters.dir };
  const clear = (
    <Button variant="secondary" onClick={() => change(NO_FILTERS)}>
      Limpar filtros
    </Button>
  );
  const empty = hasFilters(applied) ? (
    <EmptyState
      icon="search"
      tone="info"
      title="Nenhuma clínica com esses filtros."
      action={clear}
    />
  ) : (
    <EmptyState
      icon="building"
      tone="info"
      title="Ainda não há nenhuma clínica."
    />
  );

  if (!data && !query.isError) return <LoadingArea />;

  return (
    <>
      {data && (
        <AttentionSection attention={data.attention} now={now} onPick={pick} />
      )}
      <section
        ref={listRef}
        tabIndex={-1}
        aria-label="Lista de clínicas"
        className="flex min-w-0 scroll-mt-20 flex-col gap-4 outline-none"
      >
        <div className="flex flex-col gap-3 rounded-[14px] border border-surface-border bg-surface px-4 py-3.5">
          <FilterPills
            label="Filtrar por situação"
            options={PILLS.map((pill) => ({
              ...pill,
              count: data?.counts[pill.value || 'ALL'] ?? 0,
            }))}
            value={filters.situation}
            onChange={(situation) => change({ situation })}
          />
          <div className="flex flex-wrap items-end gap-3">
            <SearchFilter
              label="Buscar"
              placeholder="Nome da clínica, CNPJ ou e-mail do titular"
              value={filters.search}
              onChange={(text) => change({ search: text })}
              className="flex-[1_1_260px] max-md:basis-full"
            />
            <SelectFilter
              label="Ciclo"
              options={CYCLES}
              value={filters.cycle}
              onChange={(cycle) =>
                change({ cycle: cycle as ClinicsFilters['cycle'] })
              }
              className="max-md:flex-1 max-md:basis-full md:w-[190px]"
            />
            <SelectFilter
              label="Ordenar"
              options={orders}
              value={order}
              onChange={(next) => next !== 'table' && change(ORDERS[next])}
              className="max-md:flex-1 max-md:basis-full md:w-[240px]"
            />
            {hasFilters(filters) && (
              <Button variant="link" onClick={() => change(NO_FILTERS)}>
                Limpar filtros
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p role="status" className="min-h-5 flex-1 text-sm font-medium">
            {data && !isPlaceholderData && countText(data)}
          </p>
          <span className="text-[13px] leading-[1.4] text-subtle">
            O sistema lembra a sua escolha e abre a lista do mesmo jeito da
            próxima vez.
          </span>
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="text-sm font-medium">
              Ver em
            </span>
            <Segmented
              label="Ver as clínicas em"
              options={LIST_VIEWS}
              value={view}
              onChange={(next) => {
                if (next === view) return;
                setChosenView(next);
                saveView(next);
              }}
            />
          </div>
        </div>
        {data ? (
          <div
            aria-busy={isPlaceholderData}
            className={cn(
              'flex flex-col gap-4',
              isPlaceholderData && 'opacity-60',
            )}
          >
            {view === 'TABLE' ? (
              <ClinicTable
                clinics={data.items}
                {...{ now, sort, empty }}
                withValues={isSuperAdmin}
                onSort={({ column, direction }) =>
                  change({ sort: column as ClinicSort, dir: direction })
                }
              />
            ) : data.items.length > 0 ? (
              <ClinicCards
                clinics={data.items}
                now={now}
                withValues={isSuperAdmin}
              />
            ) : (
              <div className="rounded-[14px] border border-surface-border bg-surface">
                {empty}
              </div>
            )}
            {data.items.length < data.total && (
              <Button
                variant="secondary"
                className="self-center max-md:h-12 max-md:w-full"
                loading={isPlaceholderData}
                loadingText="Carregando..."
                onClick={() => setLimit(limit + LIST_STEP)}
              >
                Carregar mais clínicas
              </Button>
            )}
          </div>
        ) : (
          <LoadFailure query={query} />
        )}
      </section>
    </>
  );
}

/** Marca a troca de endereço que a própria lista fez. */
const OWN_STATE = { fromList: true };

/** Plataforma › Clínicas. O atendente vê a mesma lista, sem os valores. */
export function ClinicsPage() {
  const { key, state } = useLocation() as Location<{
    fromList?: boolean;
  } | null>;
  const isSuperAdmin = useIsSuperAdmin();
  const isOwn = state?.fromList === true;
  // A busca do topo e o menu recomeçam a lista; os filtros dela, não.
  const [round, setRound] = useState(key);
  if (!isOwn && key !== round) setRound(key);
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <PageIntro
        title="Clínicas"
        action={
          isSuperAdmin && (
            <Link
              to={NEW_CLINIC_PATH}
              className={cn(buttonStyles(), 'max-md:h-12 max-md:w-full')}
            >
              <Icon name="plus" strokeWidth={2} />
              Nova clínica
            </Link>
          )
        }
      >
        Todas as clínicas da DaskClinic, com a situação da assinatura. A clínica
        de demonstração não entra nesta lista.
      </PageIntro>
      <ClinicsArea key={round} />
    </div>
  );
}

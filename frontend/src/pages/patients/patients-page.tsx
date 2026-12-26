import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import type { Location } from 'react-router';
import { CONTROL } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { DeactivatePatientDialog } from '@/components/patients/deactivate-patient-dialog';
import { EditPatientDialog } from '@/components/patients/edit-patient-dialog';
import { NewPatientDialog } from '@/components/patients/new-patient-dialog';
import { SoonLink } from '@/components/soon-link';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { LoadFailure } from '@/components/ui/load-failure';
import { EmptyState } from '@/components/ui/screen-state';
import { SoonTag } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useDebounced } from '@/hooks/use-debounced';
import { useDialog } from '@/hooks/use-dialog';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNotify } from '@/hooks/use-notify';
import { useSavePreference } from '@/lib/account/use-save-preference';
import { applyMask } from '@/lib/format/masks';
import { INCOMPLETE_PATH, PATIENTS_PATH } from '@/lib/patients/paths';
import { usePatientAccess } from '@/lib/patients/patient-access';
import {
  hasFilters,
  NO_FILTERS,
  NO_PROMOTIONS_TAG,
  orderText,
  toQuery,
} from '@/lib/patients/patient-filters';
import type {
  PatientFilters,
  PatientsState,
} from '@/lib/patients/patient-filters';
import {
  DUPLICATE_REASONS,
  monthName,
  NO_PROMOTIONS,
  ORIGIN_LABELS,
  patientsText,
} from '@/lib/patients/patient-texts';
import type {
  Origin,
  PatientRow,
  PatientSituation,
  PatientsList,
} from '@/lib/patients/patients-api';
import { usePatientActions, usePatients } from '@/lib/patients/use-patients';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { PatientsView } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';
import { PatientListItem, PatientPreview } from './patient-preview';
import { PatientTable } from './patient-table';
import type { PatientListActions } from './patient-table';

const SITUATIONS = [
  { value: 'ACTIVE', label: 'Ativos' },
  { value: 'INACTIVE', label: 'Inativos' },
  { value: 'ALL', label: 'Todos' },
] as const satisfies readonly { value: PatientSituation; label: string }[];

const VIEWS = [
  { value: 'TABLE', label: 'Tabela', icon: 'table' },
  { value: 'PREVIEW', label: 'Lista e prévia', icon: 'listDetail' },
] as const satisfies readonly {
  value: PatientsView;
  label: string;
  icon: string;
}[];

const ORIGINS = Object.entries(ORIGIN_LABELS) as [Origin, string][];

/** Uma pílula que liga um filtro, com quantos há nele. */
function TogglePill({
  on,
  label,
  count,
  countClassName,
  onClick,
}: {
  on: boolean;
  label: string;
  count: number;
  countClassName: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium max-md:min-h-11',
        on
          ? 'border-brand bg-surface-active text-info-text'
          : 'border-button-secondary-border bg-button-secondary text-label hover:bg-[image:linear-gradient(var(--nav-hover),var(--nav-hover))]',
      )}
    >
      {label}
      <span
        className={cn(
          'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold',
          countClassName,
        )}
      >
        {count}
      </span>
    </button>
  );
}

/** Um filtro com o nome ao lado, e não em cima. */
function InlineSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly [value: string, label: string][];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex min-w-0 items-center gap-1.5 text-[13px] text-label max-md:flex-[1_1_100%]">
      <span className="flex-none max-md:w-16">{label}</span>
      <span className="relative min-w-0 max-md:flex-1">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            CONTROL,
            'cursor-pointer appearance-none truncate pr-9 md:h-9 md:w-[170px] md:text-sm [&>option]:bg-surface-overlay',
          )}
        >
          <option value="">Todas</option>
          {options.map(([id, text]) => (
            <option key={id} value={id}>
              {text}
            </option>
          ))}
        </select>
        <Icon
          name="chevronDown"
          size={16}
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-subtle"
        />
      </span>
    </label>
  );
}

const CARD =
  'flex min-w-0 flex-col rounded-xl border border-surface-border bg-surface';

function LoadingArea() {
  return (
    <div className={CARD}>
      <LoadingLabel />
      <div className="flex flex-col gap-2.5 border-b border-surface-border px-4 py-3.5">
        {/* A altura dos filtros com a ordem, em cada largura. */}
        <Skeleton className="h-[393px] rounded-lg min-[480px]:h-[339px] md:h-[235px] lg:h-[189px] xl:h-[126px]" />
      </div>
      {[0, 1, 2, 3, 4, 5].map((row) => (
        <div
          key={row}
          className="flex items-center gap-3 border-b border-overlay-divider px-4 py-3.5 last:border-b-0"
        >
          <Skeleton className="size-8 flex-none rounded-full" />
          <Skeleton className="w-1/3" />
        </div>
      ))}
    </div>
  );
}

function DuplicatesBanner({
  duplicates: { count, first },
}: {
  duplicates: NonNullable<PatientsList['summary']['duplicates']>;
}) {
  if (!first) return null;
  const [one, other] = first.names;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-3.5 gap-y-1 rounded-[10px] border border-pro-laranja-ring bg-notice-laranja-bg px-3.5 py-2.5 text-sm text-notice-laranja-text"
    >
      <Icon name="alert" size={18} />
      <span className="min-w-0 flex-[1_1_220px] wrap-anywhere md:flex-[1_1_320px]">
        <strong className="font-medium">
          {count === 1
            ? '1 possível duplicado:'
            : `${count} possíveis duplicados:`}
        </strong>{' '}
        {one} e {other} {DUPLICATE_REASONS[first.reason]}
        {first.reason === 'PHONE' &&
          first.phone &&
          `, ${applyMask('phone', first.phone)}`}
        .
      </span>
      <SoonLink className="font-medium text-current max-md:min-h-11">
        Comparar e juntar
      </SoonLink>
    </div>
  );
}

const footerText = (
  { patients, total, page, pageSize }: PatientsList,
  filters: PatientFilters,
): string => {
  if (hasFilters(filters)) {
    return total === 1
      ? '1 paciente encontrado'
      : `${total} pacientes encontrados`;
  }
  const all = total === 1 ? '1 paciente ativo' : `${total} pacientes ativos`;
  if (total <= pageSize) return `Mostrando ${patients.length} de ${all}`;
  const start = (page - 1) * pageSize;
  return `Mostrando ${start + 1} a ${start + patients.length} de ${all}`;
};

function PatientsArea({ timeZone }: { timeZone: string }) {
  const { state } = useLocation() as Location<PatientsState | null>;
  const navigate = useNavigate();
  const notify = useNotify();
  const { session } = useSession();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { canEdit, isOwner } = usePatientAccess();
  const { reactivate } = usePatientActions();
  const [filters, setFilters] = useState<PatientFilters>(() => ({
    ...NO_FILTERS,
    ...state?.filters,
  }));
  const [chosenView, setChosenView] = useState<PatientsView | null>(null);
  const saveView = useSavePreference('patientsView', () => setChosenView(null));
  const [selected, setSelected] = useState<string | null>(null);
  const [reactivating, setReactivating] = useState<string | null>(null);
  const creating = useDialog();
  const editing = useDialog<PatientRow>();
  const deactivating = useDialog<PatientRow>();
  const listRef = useRef<HTMLElement>(null);
  const view = chosenView ?? session?.user.patientsView ?? 'TABLE';

  const typed = useDebounced(filters.search);
  // Limpar a busca vale na hora, sem esperar a pessoa parar de digitar.
  const applied = { ...filters, search: filters.search && typed };
  const query = usePatients(toQuery(applied));
  const { data, isPlaceholderData } = query;

  const change = (next: Partial<PatientFilters>) => {
    setFilters((before) => ({ ...before, page: 1, ...next }));
  };

  // O Voltar e o F5 trazem a mesma lista. Com uma janela aberta, espera: trocar
  // o endereço a fecharia.
  const isBusy =
    creating.props.open || editing.props.open || deactivating.props.open;
  const saved = JSON.stringify(applied);
  const asksNew = state?.newPatient === true;
  useEffect(() => {
    if (isBusy) return;
    const current = JSON.stringify({ ...NO_FILTERS, ...state?.filters });
    if (saved === current && !asksNew) return;
    void navigate(PATIENTS_PATH, {
      replace: true,
      preventScrollReset: true,
      state: {
        filters: JSON.parse(saved) as PatientFilters,
        fromList: true,
      } satisfies PatientsState,
    });
  }, [saved, state, asksNew, isBusy, navigate]);

  // A janela pedida pela busca do topo abre depois que o pedido sai do
  // endereço. Assim, o F5 não a abre de novo.
  const wantsNew = useRef(asksNew && canEdit);
  const { show: showNew } = creating;
  useEffect(() => {
    if (!wantsNew.current || asksNew) return;
    wantsNew.current = false;
    showNew(true);
  });

  const focusList = () => listRef.current?.focus({ preventScroll: true });
  const actions: PatientListActions = {
    ...{ canEdit, reactivating },
    onEdit: editing.show,
    onDeactivate: deactivating.show,
    onReactivate: ({ id, name }) => {
      if (reactivating) return;
      setReactivating(id);
      reactivate(id)
        .then(() => {
          focusList();
          notify.success(`${name}: cadastro reativado.`);
        })
        .catch(notify.apiError)
        .finally(() => setReactivating(null));
    },
  };

  const summary = data?.summary;
  const tags = data?.tags ?? [];
  // A etiqueta apagada, por aqui ou por outra pessoa, sai do filtro.
  const isTagGone =
    data !== undefined &&
    filters.tag !== '' &&
    filters.tag !== NO_PROMOTIONS_TAG &&
    !tags.some(({ id }) => id === filters.tag);
  if (isTagGone) change({ tag: '' });

  const duplicates = summary?.duplicates;
  const patients = data?.patients ?? [];
  const current =
    patients.find(({ id }) => id === selected) ?? patients.at(0) ?? null;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const go = (page: number) => {
    setFilters((before) => ({ ...before, page }));
    listRef.current?.scrollIntoView?.({ block: 'start' });
    focusList();
  };

  const newButton = canEdit && (
    <WriteButton
      variant="link"
      onClick={() => creating.show(true)}
      className="max-md:h-11"
    >
      Cadastrar novo paciente
    </WriteButton>
  );
  const isFirstTime = !hasFilters(applied);
  const empty = (
    <EmptyState
      icon={isFirstTime ? 'patients' : 'search'}
      tone="info"
      title={
        isFirstTime ? 'Nenhum paciente ativo' : 'Nenhum paciente encontrado'
      }
      description={
        applied.search.trim()
          ? 'Confira a grafia ou busque pelo CPF ou pelo celular.'
          : isFirstTime
            ? undefined
            : 'Mude os filtros para ver outros pacientes.'
      }
      action={newButton}
    />
  );

  const heading = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
      {isDesktop && (
        <h1 className="font-heading text-2xl leading-tight font-semibold">
          Pacientes
        </h1>
      )}
      <span className="min-h-5 min-w-40 text-sm text-subtle">
        {summary &&
          `${summary.active} ${summary.active === 1 ? 'ativo' : 'ativos'} · ${summary.inactive} ${summary.inactive === 1 ? 'inativo' : 'inativos'}`}
      </span>
      {canEdit && (
        <div className="ml-auto flex flex-wrap gap-2 max-md:w-full max-md:[&>button]:h-12 max-md:[&>button]:flex-[1_1_100%]">
          {isOwner && (
            <>
              <Button
                variant="secondary"
                size="md"
                disabled
                className="max-md:order-1"
              >
                <Icon name="team" size={16} />
                Juntar duplicados <SoonTag />
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled
                className="max-md:order-1"
              >
                <Icon name="upload" size={16} />
                Importar planilha <SoonTag />
              </Button>
            </>
          )}
          <WriteButton
            icon="plus"
            size="md"
            onClick={() => creating.show(true)}
          >
            Novo paciente
          </WriteButton>
        </div>
      )}
    </div>
  );

  return (
    <>
      {heading}
      {!data &&
        (query.isError ? <LoadFailure query={query} /> : <LoadingArea />)}
      {duplicates && duplicates.count > 0 && (
        <DuplicatesBanner duplicates={duplicates} />
      )}
      {data && summary && (
        <section
          ref={listRef}
          tabIndex={-1}
          aria-label="Lista de pacientes"
          className={cn(CARD, 'scroll-mt-20 outline-none')}
        >
          <div className="flex flex-wrap items-center gap-2.5 border-b border-surface-border px-4 py-3.5">
            <label className="relative min-w-0 flex-[1_1_280px] max-md:basis-full md:max-w-[406px]">
              <span className="sr-only">Buscar na lista de pacientes</span>
              <Icon
                name="search"
                size={16}
                className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-subtle"
              />
              <input
                type="search"
                value={filters.search}
                maxLength={100}
                placeholder="Nome, CPF ou celular"
                onChange={(event) => change({ search: event.target.value })}
                className={cn(
                  CONTROL,
                  'pl-10 text-ellipsis placeholder:text-placeholder',
                )}
              />
            </label>
            <Segmented
              label="Situação"
              options={SITUATIONS}
              value={filters.situation}
              onChange={(situation) => change({ situation })}
              className="max-md:w-full"
            />
            <TogglePill
              label="Cadastros incompletos"
              count={summary.incomplete}
              countClassName="bg-tag-warning-bg text-tag-warning-text"
              on={filters.incomplete}
              onClick={() => change({ incomplete: !filters.incomplete })}
            />
            <TogglePill
              label={`Aniversariantes de ${monthName(data.month)}`}
              count={summary.birthdays}
              countClassName="bg-tag-success-bg text-tag-success-text"
              on={filters.birthdays}
              onClick={() => change({ birthdays: !filters.birthdays })}
            />
            <InlineSelect
              label="Origem"
              value={filters.origin}
              options={ORIGINS}
              onChange={(origin) => change({ origin: origin as Origin | '' })}
            />
            <InlineSelect
              label="Etiqueta"
              value={filters.tag}
              options={[
                ...tags.map(({ id, name }) => [id, name] as [string, string]),
                [NO_PROMOTIONS_TAG, NO_PROMOTIONS],
              ]}
              onChange={(tag) => change({ tag })}
            />
            {hasFilters(filters) && (
              <Button
                variant="link"
                size="sm"
                className="max-md:h-11"
                onClick={() => change({ ...NO_FILTERS, sort: filters.sort })}
              >
                Limpar filtros
              </Button>
            )}
            {isDesktop && (
              <Segmented
                label="Modo de visão"
                size="sm"
                options={VIEWS}
                value={view}
                onChange={(next) => {
                  if (next === view) return;
                  setChosenView(next);
                  saveView(next);
                }}
                className="ml-auto"
              />
            )}
          </div>
          <div
            aria-busy={isPlaceholderData}
            className={cn(isPlaceholderData && 'opacity-60')}
          >
            {isDesktop && view === 'PREVIEW' && current ? (
              <div className="grid grid-cols-[minmax(0,300px)_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
                <div
                  role="group"
                  aria-label="Pacientes: escolha um para ver a prévia"
                  className="flex min-w-0 flex-col gap-0.5 border-r border-surface-border p-2"
                >
                  <div className="flex justify-between gap-2 px-2 pt-1.5 pb-2 text-xs text-subtle">
                    <span>{patientsText(data.total)}</span>
                    <span>{orderText(filters.sort)}</span>
                  </div>
                  {patients.map((patient) => (
                    <PatientListItem
                      key={patient.id}
                      patient={patient}
                      on={patient.id === current.id}
                      onPick={() => setSelected(patient.id)}
                    />
                  ))}
                </div>
                <PatientPreview
                  key={current.id}
                  patient={current}
                  timeZone={timeZone}
                  {...actions}
                />
              </div>
            ) : (
              <PatientTable
                {...{ patients, timeZone, empty }}
                sort={filters.sort}
                onSort={(sort) => change({ sort })}
                {...actions}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 border-t border-surface-border px-4 py-3 text-[13px] text-subtle">
            <span role="status">
              {!isPlaceholderData && footerText(data, applied)}
            </span>
            {canEdit && (
              <Link
                to={INCOMPLETE_PATH}
                className="font-medium text-link underline hover:no-underline max-md:py-2.5"
              >
                Ver a lista de cadastros incompletos
              </Link>
            )}
            {pages > 1 && (
              <div className="ml-auto flex gap-1.5 max-md:w-full max-md:[&>button]:h-11 max-md:[&>button]:flex-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.page <= 1 || isPlaceholderData}
                  onClick={() => go(data.page - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.page >= pages || isPlaceholderData}
                  onClick={() => go(data.page + 1)}
                >
                  Próxima
                </Button>
              </div>
            )}
          </div>
        </section>
      )}
      <NewPatientDialog
        key={`new-${creating.round}`}
        {...creating.props}
        {...{ tags, timeZone }}
      />
      {editing.target && (
        <EditPatientDialog
          key={`edit-${editing.round}`}
          {...editing.props}
          target={editing.target}
          {...{ tags, timeZone }}
        />
      )}
      {deactivating.target && (
        <DeactivatePatientDialog
          key={`deactivate-${deactivating.round}`}
          {...deactivating.props}
          patient={deactivating.target}
          onDone={focusList}
        />
      )}
    </>
  );
}

/** Pacientes: a tabela, ou a lista com a prévia ao lado. */
export function PatientsPage() {
  const { key, state } = useLocation() as Location<PatientsState | null>;
  const clinic = activeClinicOf(useSession().session);
  // A busca do topo e o menu recomeçam a lista; os filtros dela, não.
  const [round, setRound] = useState(key);
  if (!state?.fromList && key !== round) setRound(key);
  if (!clinic) return null;
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <PatientsArea key={`${clinic.id}-${round}`} timeZone={clinic.timezone} />
    </div>
  );
}

import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { WriteButton } from '@/components/subscription/write-button';
import { buttonStyles } from '@/components/ui/button-styles';
import { SearchFilter } from '@/components/ui/filter-fields';
import { SectionCard } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { useDialog } from '@/hooks/use-dialog';
import { useNotify } from '@/hooks/use-notify';
import { useSavePreference } from '@/lib/account/use-save-preference';
import { NEW_SERVICE_PATH } from '@/lib/services/paths';
import { countText, matchesSearch } from '@/lib/services/service-texts';
import { servicesApi } from '@/lib/services/services-api';
import type {
  ServiceCategory,
  ServiceListItem,
  ServicesView,
} from '@/lib/services/services-api';
import { useServiceActions, useServices } from '@/lib/services/use-services';
import { useSession } from '@/lib/session/session';
import type { ListView } from '@/lib/session/session-api';
import { useReadOnly } from '@/lib/subscription/read-only';
import { cn } from '@/lib/utils';
import { CategoriesCard } from './categories-card';
import { DeactivateServiceDialog } from './service-actions';
import type { ServiceListProps } from './service-actions';
import { ServiceCards } from './service-cards';
import { ServiceTable } from './service-table';

const VIEWS = [
  { value: 'CARDS', label: 'Cartões' },
  { value: 'TABLE', label: 'Tabela' },
] as const satisfies readonly { value: ListView; label: string }[];

type Situation = 'active' | 'inactive' | 'all';
const ALL = 'all';

const LABEL = 'text-sm font-medium';

function NewServiceButton() {
  const { isReadOnly } = useReadOnly();
  const className = 'max-md:h-12 max-md:w-full';
  // Travado, o botão explica o motivo. Livre, é um link de verdade.
  if (isReadOnly) {
    return (
      <WriteButton icon="plus" className={className}>
        Novo serviço
      </WriteButton>
    );
  }
  return (
    <Link to={NEW_SERVICE_PATH} className={cn(buttonStyles(), className)}>
      <Icon name="plus" strokeWidth={2} />
      Novo serviço
    </Link>
  );
}

function CategoryGroup({
  category,
  view,
  ...list
}: { category: ServiceCategory; view: ListView } & ServiceListProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2
          id={id}
          className="font-heading text-[17px] leading-[1.3] font-semibold wrap-anywhere"
        >
          {category.name}
        </h2>
        <span className="text-[13px] text-subtle">
          {countText(list.services.length, 'serviço', 'serviços')}
        </span>
      </div>
      {view === 'CARDS' ? (
        <ServiceCards {...list} />
      ) : (
        <ServiceTable category={category.name} {...list} />
      )}
    </section>
  );
}

function ServicesList({
  view: { categories, services, professionals },
  timeZone,
}: {
  view: ServicesView;
  timeZone: string;
}) {
  const { session } = useSession();
  const notify = useNotify();
  const { saveService } = useServiceActions();
  const [search, setSearch] = useState('');
  const [situation, setSituation] = useState<Situation>('active');
  const [chosenCategory, setChosenCategory] = useState(ALL);
  const [chosenView, setChosenView] = useState<ListView | null>(null);
  const saveView = useSavePreference('servicesView', () => setChosenView(null));
  const [reactivating, setReactivating] = useState<string | null>(null);
  const dialog = useDialog<ServiceListItem>();
  const listRef = useRef<HTMLDivElement>(null);
  const view = chosenView ?? session?.user.servicesView ?? 'CARDS';

  // Só as categorias com serviço entram no filtro.
  const used = categories.filter(({ id }) =>
    services.some(({ categoryId }) => categoryId === id),
  );
  const category = used.some(({ id }) => id === chosenCategory)
    ? chosenCategory
    : ALL;
  const activeCount = services.filter(({ isActive }) => isActive).length;
  const shown = services.filter(
    (service) =>
      (situation === 'all' || (situation === 'active') === service.isActive) &&
      (category === ALL || service.categoryId === category) &&
      matchesSearch(service.name, search),
  );
  const groups = categories
    .map((item) => ({
      category: item,
      services: shown.filter(({ categoryId }) => categoryId === item.id),
    }))
    .filter((group) => group.services.length > 0);

  // O botão clicado some com o serviço que saiu do filtro.
  const focusList = () => listRef.current?.focus({ preventScroll: true });

  const reactivate = async (service: ServiceListItem) => {
    if (reactivating) return;
    setReactivating(service.id);
    try {
      await saveService(() => servicesApi.save(service.id, { isActive: true }));
      focusList();
      notify.success(
        `${service.name} reativado. Ele volta aos novos agendamentos e orçamentos; para aparecer no link, ligue "Aparece no link público" no serviço.`,
      );
    } catch (error) {
      notify.apiError(error);
    } finally {
      setReactivating(null);
    }
  };

  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <SearchFilter
          label="Buscar serviço"
          placeholder="Nome do serviço"
          value={search}
          onChange={setSearch}
          labelClassName={cn(LABEL, 'text-foreground')}
          className="flex-1 basis-[260px] md:max-w-[360px]"
        />
        <div className="flex min-w-0 flex-col items-start gap-1.5 max-md:w-full max-md:items-stretch">
          <span aria-hidden="true" className={LABEL}>
            Mostrar
          </span>
          <Segmented
            label="Mostrar serviços"
            options={[
              { value: 'active', label: `Ativos (${activeCount})` },
              {
                value: 'inactive',
                label: `Inativos (${services.length - activeCount})`,
              },
              { value: 'all', label: 'Todos' },
            ]}
            value={situation}
            onChange={setSituation}
          />
        </div>
        {used.length > 0 && (
          <div className="flex min-w-0 flex-col items-start gap-1.5 max-md:w-full max-md:items-stretch">
            <span aria-hidden="true" className={LABEL}>
              Categoria
            </span>
            <Segmented
              label="Filtrar por categoria"
              wrap
              options={[
                { value: ALL, label: 'Todas' },
                ...used.map(({ id, name }) => ({ value: id, label: name })),
              ]}
              value={category}
              onChange={setChosenCategory}
            />
          </div>
        )}
        <div className="ml-auto max-md:w-full">
          <NewServiceButton />
        </div>
      </div>
      <div className="-mb-1 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
        <span className="text-[13px] leading-[1.4] text-subtle">
          O sistema lembra a sua escolha e abre a lista do mesmo jeito da
          próxima vez.
        </span>
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={LABEL}>
            Ver em
          </span>
          <Segmented
            label="Ver os serviços em"
            options={VIEWS}
            value={view}
            onChange={(next) => {
              if (next === view) return;
              setChosenView(next);
              saveView(next);
            }}
          />
        </div>
      </div>
      <CategoriesCard categories={categories} services={services} />
      <div
        ref={listRef}
        tabIndex={-1}
        className="flex min-w-0 flex-col gap-[18px] outline-none"
      >
        {groups.map((group) => (
          <CategoryGroup
            key={group.category.id}
            {...group}
            {...{ view, timeZone, professionals, reactivating }}
            onDeactivate={dialog.show}
            onReactivate={(service) => void reactivate(service)}
          />
        ))}
        {groups.length === 0 && (
          <p
            role="status"
            className="rounded-[14px] border border-dashed border-input-border bg-surface px-4 py-6 text-center text-sm text-label"
          >
            {services.length === 0
              ? 'Nenhum serviço cadastrado ainda.'
              : situation === 'inactive'
                ? 'Nenhum serviço inativo com esses filtros.'
                : 'Nenhum serviço encontrado com esses filtros.'}
          </p>
        )}
      </div>
      <SectionCard icon="info" title="Como funciona">
        <ul className="flex list-disc flex-col gap-1.5 pl-[18px] text-[13px] leading-[1.45] text-label">
          <li>
            Serviço nunca é excluído, só inativado. O histórico e os relatórios
            continuam com ele.
          </li>
          <li>
            Inativo, ele some dos novos agendamentos, do link público e dos
            orçamentos novos.
          </li>
          <li>O que já está marcado ou vendido continua valendo.</li>
          <li>O preço padrão pode ser mudado na hora de cobrar.</li>
        </ul>
      </SectionCard>
      {dialog.target && (
        <DeactivateServiceDialog
          key={dialog.round}
          {...dialog.props}
          service={dialog.target}
          onDone={focusList}
        />
      )}
    </div>
  );
}

/** Do tamanho da tela pronta, para nada pular quando os dados chegam. */
function Loading() {
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <LoadingLabel />
      <Skeleton className="h-[346px] rounded-lg @min-[380px]:h-[302px] @min-[620px]:h-[144px] @min-[926px]:h-[118px] @min-[1078px]:h-[66px]" />
      <Skeleton className="-mb-1 h-[90px] rounded-lg @min-[450px]:h-[72px] @min-[620px]:h-[66px] @min-[680px]:h-10" />
      <Skeleton className="h-[535px] rounded-[14px] @min-[310px]:h-[392px] @min-[350px]:h-[373px] @min-[450px]:h-[301px] @min-[620px]:h-[308px] @min-[700px]:h-[221px] @min-[770px]:h-[262px] @min-[870px]:h-[175px]" />
      <Skeleton className="-mb-1 h-5 w-40" />
      <div className="grid grid-cols-1 gap-3 @min-[620px]:grid-cols-2 @min-[960px]:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <Skeleton
            key={item}
            className="h-[194px] rounded-[14px] md:h-[184px]"
          />
        ))}
      </div>
    </div>
  );
}

function OwnerServicesPage({ timeZone }: { timeZone: string }) {
  const query = useServices();
  return (
    <SettingsPage
      title="Serviços"
      description="O catálogo da clínica: o que a agenda, o link público, a cobrança e os orçamentos oferecem."
      query={query}
      skeleton={<Loading />}
    >
      {(view) => <ServicesList view={view} timeZone={timeZone} />}
    </SettingsPage>
  );
}

/** Configurações › Serviços: o catálogo da clínica aberta. */
export function ServicesPage() {
  return (
    <OwnersOnly>
      {({ timezone }) => <OwnerServicesPage timeZone={timezone} />}
    </OwnersOnly>
  );
}

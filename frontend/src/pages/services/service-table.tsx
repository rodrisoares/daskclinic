import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { Column } from '@/components/data-table/columns';
import { DataTable } from '@/components/data-table/data-table';
import { StatusTag } from '@/components/ui/status-tag';
import { shortName } from '@/lib/professionals/professional-texts';
import { ownTermsTexts, performersOf } from '@/lib/services/performers';
import { servicePath } from '@/lib/services/paths';
import {
  extrasOf,
  kindText,
  linkText,
  priceText,
  situationText,
} from '@/lib/services/service-texts';
import type { ServiceListItem } from '@/lib/services/services-api';
import { ServiceButtons } from './service-actions';
import type { ServiceListProps } from './service-actions';

/** O valor padrão, com o de quem tem um próprio embaixo. */
const WithOwn = ({
  texts,
  children,
}: {
  texts: string[];
  children: ReactNode;
}) => (
  <span className="flex flex-col items-end gap-0.5">
    {children}
    {texts.map((text) => (
      <span key={text} className="text-xs text-subtle">
        {text}
      </span>
    ))}
  </span>
);

/** Os serviços de uma categoria, em tabela. Cada uma tem a sua ordem. */
export function ServiceTable({
  category,
  services,
  professionals,
  timeZone,
  ...actions
}: ServiceListProps & { category: string }) {
  const namesOf = (service: ServiceListItem) =>
    performersOf(service, professionals)
      // "Dra. Ana" não quebra no meio.
      .map(({ displayName }) => shortName(displayName).replace(' ', '\u00a0'))
      .join(', ');
  const columns: Column<ServiceListItem>[] = [
    {
      id: 'service',
      header: 'Serviço',
      width: '26%',
      sortValue: ({ name }) => name,
      cell: (service) => {
        const extras = extrasOf(service);
        return (
          <span className="flex items-start gap-2">
            <span
              aria-hidden="true"
              style={{ background: service.color }}
              className="mt-px h-[18px] w-1 flex-none rounded-xs"
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-1.5">
                <Link
                  to={servicePath(service.id)}
                  className="font-medium wrap-anywhere hover:underline"
                >
                  {service.name}
                </Link>
                {!service.isActive && (
                  <StatusTag className="px-2">
                    {situationText(service, timeZone)}
                  </StatusTag>
                )}
              </span>
              {extras.length > 0 && (
                <span className="text-xs font-normal text-subtle">
                  {extras.join(' · ')}
                </span>
              )}
            </span>
          </span>
        );
      },
    },
    {
      id: 'kind',
      header: 'Tipo',
      width: '15%',
      sortValue: kindText,
      cell: (service) => (
        <span className="text-[13px] text-label">{kindText(service)}</span>
      ),
    },
    {
      id: 'duration',
      header: 'Duração',
      width: '9%',
      align: 'right',
      sortValue: ({ durationMinutes }) => durationMinutes,
      cell: (service) => (
        <WithOwn
          texts={ownTermsTexts(service, professionals).duration}
        >{`${service.durationMinutes} min`}</WithOwn>
      ),
    },
    {
      id: 'price',
      header: 'Preço padrão',
      width: '12%',
      align: 'right',
      sortValue: ({ priceCents }) => priceCents,
      cell: (service) => (
        <WithOwn texts={ownTermsTexts(service, professionals).price}>
          <span className="font-medium">{priceText(service.priceCents)}</span>
        </WithOwn>
      ),
    },
    {
      id: 'people',
      header: 'Quem faz',
      width: '10%',
      sortValue: (service) => namesOf(service),
      cell: (service) => (
        <span className="text-[13px] wrap-anywhere text-label">
          {namesOf(service) || 'Ninguém'}
        </span>
      ),
    },
    {
      id: 'link',
      header: 'No link',
      width: '11%',
      sortValue: linkText,
      cell: (service) => (
        <span className="text-[13px] text-label">{linkText(service)}</span>
      ),
    },
    {
      id: 'actions',
      kind: 'actions',
      width: '17%',
      cell: (service) => (
        <ServiceButtons service={service} compact {...actions} />
      ),
    },
  ];
  return (
    <div className="overflow-hidden rounded-xl border border-surface-border bg-surface">
      <DataTable
        caption={`Serviços de ${category}`}
        columns={columns}
        rows={services}
        rowKey={({ id }) => id}
        minWidth={940}
        empty={null}
      />
    </div>
  );
}

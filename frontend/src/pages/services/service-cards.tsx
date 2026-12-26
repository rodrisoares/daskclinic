import { useId } from 'react';
import { ProfessionalPill } from '@/components/professionals/professional-avatar';
import { StatusTag } from '@/components/ui/status-tag';
import { ownTermsTexts, performersOf } from '@/lib/services/performers';
import {
  extrasOf,
  kindText,
  priceText,
  situationText,
} from '@/lib/services/service-texts';
import type { ServiceListItem } from '@/lib/services/services-api';
import { cn } from '@/lib/utils';
import { ServiceButtons } from './service-actions';
import type { ServiceListProps } from './service-actions';

function ServiceCard({
  service,
  professionals,
  timeZone,
  ...actions
}: { service: ServiceListItem } & Omit<ServiceListProps, 'services'>) {
  const id = useId();
  const { isActive, showOnline } = service;
  const extras = extrasOf(service);
  const people = performersOf(service, professionals);
  const own = ownTermsTexts(service, professionals);
  const ownTexts = [...own.price, ...own.duration];
  return (
    <article
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-2.5 rounded-[14px] border px-4 py-3.5',
        isActive
          ? 'border-surface-border bg-surface'
          : 'border-button-secondary-border bg-surface-raised',
      )}
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          style={{ background: service.color }}
          className="w-1.5 flex-none self-stretch rounded-[3px]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3
            id={id}
            className="text-[15px] leading-[1.3] font-semibold wrap-anywhere"
          >
            {service.name}
          </h3>
          <span className="text-[13px] text-subtle">{kindText(service)}</span>
        </div>
        <StatusTag tone={isActive ? 'success' : 'neutral'} className="px-2">
          {situationText(service, timeZone)}
        </StatusTag>
      </div>
      <p className="flex flex-wrap items-baseline gap-2">
        <strong className="text-lg leading-tight font-semibold tabular-nums">
          {priceText(service.priceCents)}
        </strong>
        <span className="text-[13px] text-subtle">
          {service.durationMinutes} min
        </span>
      </p>
      {(showOnline || extras.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {showOnline && (
            <StatusTag tone="info" className="px-2">
              {service.showPriceOnline
                ? 'Online, com preço'
                : 'Online, sem preço'}
            </StatusTag>
          )}
          {extras.map((extra) => (
            <StatusTag key={extra} className="px-2 whitespace-normal">
              {extra}
            </StatusTag>
          ))}
        </div>
      )}
      {ownTexts.length > 0 && (
        <p className="rounded-lg bg-surface-raised px-2.5 py-1.5 text-[13px] leading-[1.45] wrap-anywhere text-label">
          Com {ownTexts.join(' · ')}
        </p>
      )}
      {people.length > 0 ? (
        <ul aria-label="Quem faz" className="flex flex-wrap gap-1.5">
          {people.map((person) => (
            <li key={person.id} className="flex max-w-full">
              <ProfessionalPill small professional={person} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[13px] text-subtle">Ninguém marcado para fazer</p>
      )}
      <div className="mt-auto flex flex-wrap gap-2 pt-1 max-md:[&>a]:h-11 max-md:[&>button]:h-11">
        <ServiceButtons service={service} {...actions} />
      </div>
    </article>
  );
}

/** Os serviços de uma categoria, em cartões. */
export function ServiceCards({ services, ...props }: ServiceListProps) {
  return (
    <ul className="grid grid-cols-1 gap-3 @min-[620px]:grid-cols-2 @min-[960px]:grid-cols-3">
      {services.map((service) => (
        <li key={service.id} className="flex min-w-0">
          <ServiceCard service={service} {...props} />
        </li>
      ))}
    </ul>
  );
}

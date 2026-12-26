import { isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';
import { PlaceholderPage } from '@/pages/placeholder-page';

/** Os cartões que ainda não chegaram, com a altura aproximada de cada um. */
function CardsSkeleton({ heights }: { heights: number[] }) {
  return (
    <>
      <LoadingLabel />
      {heights.map((height, index) => (
        <div
          key={index}
          style={{ height }}
          className="flex flex-col gap-4 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
        >
          <div className="flex items-center gap-3">
            <Skeleton className="size-8 flex-none rounded-lg" />
            <Skeleton className="w-44" />
          </div>
          <Skeleton className="w-4/5" />
          <Skeleton className="w-3/5" />
        </div>
      ))}
    </>
  );
}

interface SettingsQuery<View> {
  data: View | undefined;
  isError: boolean;
  error: unknown;
  isFetching: boolean;
  refetch: () => unknown;
}

/** Uma tela de Configurações: o caminho, o título, a frase e os cartões. */
export function SettingsPage<View>({
  title,
  parent,
  description,
  query,
  skeleton,
  children,
}: {
  title: string;
  /** A tela de cima, quando esta é de dentro dela. */
  parent?: { label: string; to: string };
  description: string;
  query: SettingsQuery<View>;
  /** A altura de cada cartão enquanto os dados não chegam. */
  skeleton: { mobile: number[]; desktop: number[] } | ReactElement;
  children: (view: View) => ReactNode;
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  // No celular, o título da tela fica no topo. O de uma tela de dentro, não.
  const Title = isDesktop ? 'h1' : 'h2';
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {parent && (
        <Link
          to={parent.to}
          className="-mb-1 flex items-center gap-1.5 self-start text-sm font-medium text-link hover:underline max-md:min-h-11"
        >
          <Icon name="arrowLeft" size={16} strokeWidth={2} />
          Voltar para {parent.label}
        </Link>
      )}
      <div className="flex flex-col gap-1">
        <nav
          aria-label="Você está em"
          className="text-[13px] wrap-anywhere text-subtle"
        >
          <span>Configurações</span> ›{' '}
          {parent && (
            <>
              <Link
                to={parent.to}
                className="font-medium text-link hover:underline"
              >
                {parent.label}
              </Link>{' '}
              ›{' '}
            </>
          )}
          <span aria-current="page">{title}</span>
        </nav>
        {(isDesktop || parent) && (
          <Title className="font-heading text-2xl leading-tight font-semibold wrap-anywhere">
            {title}
          </Title>
        )}
        <p className="max-w-[820px] text-sm leading-[1.45] text-nav-text">
          {description}
        </p>
      </div>
      {query.data !== undefined ? (
        children(query.data)
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : isValidElement(skeleton) ? (
        skeleton
      ) : (
        <CardsSkeleton
          heights={isDesktop ? skeleton.desktop : skeleton.mobile}
        />
      )}
    </div>
  );
}

/** Só os donos abrem as Configurações. Outra clínica recomeça a tela. */
export function OwnersOnly({
  children,
}: {
  children: (clinic: SessionClinic) => ReactNode;
}) {
  const clinic = activeClinicOf(useSession().session);
  if (clinic?.role !== 'OWNER') return <PlaceholderPage />;
  return <div key={clinic.id}>{children(clinic)}</div>;
}

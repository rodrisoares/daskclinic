import type { ComponentProps, ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { SOON_MESSAGE } from '@/components/soon-link';
import { WriteButton } from '@/components/subscription/write-button';
import { buttonStyles } from '@/components/ui/button-styles';
import { SectionCard, SoonTag, SoonText } from '@/components/ui/section-card';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { greetingAt, todayText } from '@/lib/home/greeting';
import { clockTime } from '@/lib/notifications/notification-times';
import { firstNameOf } from '@/lib/session/person';
import { usePerson } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';

/** Cria algo cuja tela ainda não existe: o clique avisa. */
function SoonAction(
  props: Pick<
    ComponentProps<typeof WriteButton>,
    'icon' | 'variant' | 'children'
  >,
) {
  const notify = useNotify();
  return <WriteButton {...props} onClick={() => notify.info(SOON_MESSAGE)} />;
}

function Actions({ role }: { role: SessionClinic['role'] }) {
  if (role === 'PROFESSIONAL') {
    return (
      <Link to="/app/agenda" className={buttonStyles({ variant: 'secondary' })}>
        <Icon name="calendar" strokeWidth={2} />
        Minha agenda
      </Link>
    );
  }
  return (
    <>
      {role === 'OWNER' ? (
        <SoonAction icon="plus" variant="secondary">
          Novo orçamento
        </SoonAction>
      ) : (
        <SoonAction variant="secondary">Vender pacote</SoonAction>
      )}
      <SoonAction icon="plus">Novo agendamento</SoonAction>
    </>
  );
}

/** A saudação, a data de hoje na clínica e, no computador, os botões. */
export function HomeHeader({ clinic }: { clinic: SessionClinic }) {
  const now = useNow();
  const { name } = usePerson();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { timezone, role } = clinic;
  const greeting = `${greetingAt(now, timezone)}, ${firstNameOf(name)}`;
  const time = clockTime(now, timezone).slice(11, 16);

  if (!isDesktop) {
    // O título da tela já está no topo.
    return (
      <div className="flex flex-col gap-0.5">
        <p className="font-heading text-xl font-semibold wrap-anywhere">
          {greeting}
        </p>
        <p className="text-[13px] text-label">
          {todayText(now, timezone, false)} · {time}
        </p>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-heading text-2xl leading-tight font-semibold wrap-anywhere">
          {greeting}
        </h1>
        <p className="text-sm wrap-anywhere text-label">
          {todayText(now, timezone)} · {time}
          {role !== 'PROFESSIONAL' && ` · ${clinic.name}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Actions role={role} />
      </div>
    </div>
  );
}

/** Um cartão que chega depois, já no lugar dele. */
export function SoonCard(
  props: Omit<ComponentProps<typeof SectionCard>, 'soon' | 'children'>,
) {
  return (
    <SectionCard {...props} soon>
      <SoonText />
    </SectionCard>
  );
}

/** Um número do dia, que chega depois. */
export const SoonNumber = ({ title }: { title: string }) => (
  <div className="flex h-full flex-col items-start gap-2 rounded-[14px] border border-surface-border bg-surface px-3.5 py-3">
    <p className="text-xs font-medium text-label md:text-[13px]">{title}</p>
    <SoonTag />
  </div>
);

/** Os números: uma grade no computador e uma faixa que desliza no celular. */
export function Numbers({
  label,
  titles,
}: {
  label: string;
  titles: readonly string[];
}) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  if (isDesktop) {
    return (
      <section aria-label={label}>
        <ul className="grid grid-cols-3 gap-3 xl:grid-cols-6">
          {titles.map((title) => (
            <li key={title}>
              <SoonNumber title={title} />
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section aria-labelledby="numeros" className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <h2
          id="numeros"
          className="flex-1 font-heading text-base font-semibold"
        >
          Números
        </h2>
        <span id="numeros-dica" className="text-xs text-subtle">
          Deslize para ver os {titles.length}
        </span>
      </div>
      <div
        role="region"
        aria-labelledby="numeros"
        aria-describedby="numeros-dica"
        tabIndex={0}
        className="-mx-3.5 snap-x snap-mandatory scroll-px-3.5 overflow-x-auto px-3.5 pt-0.5 pb-2"
      >
        <ul className="flex w-max gap-2">
          {titles.map((title) => (
            <li key={title} className="w-39 flex-none snap-start">
              <SoonNumber title={title} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Cartões lado a lado no computador, um embaixo do outro no celular. */
export const Row = ({ children }: { children: ReactNode }) => (
  <div className="grid gap-3 md:gap-4 lg:auto-cols-fr lg:grid-flow-col">
    {children}
  </div>
);

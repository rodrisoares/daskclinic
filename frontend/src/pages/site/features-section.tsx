import { useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';
import { FEATURES } from './features';
import { Miniature } from './miniatures/miniatures';
import { TrialLink } from './site-links';
import { CheckItem, SiteHeading, SiteSection } from './site-parts';

const tabId = (id: string) => `tab-${id}`;

/** As partes do sistema, em abas, com a miniatura de cada tela. */
export function FeaturesSection() {
  const [current, setCurrent] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const feature = FEATURES[current];

  const onKeyDown = (event: KeyboardEvent) => {
    const last = FEATURES.length - 1;
    const next = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowDown: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      ArrowUp: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setCurrent(next);
    tabs.current[next]?.focus();
  };

  return (
    <SiteSection id="funcionalidades" titleId="h-func" tone="white">
      <div className="flex flex-col gap-[22px] lg:gap-9">
        <SiteHeading
          id="h-func"
          title="Do primeiro horário ao fechamento do caixa"
        >
          Oito partes do sistema, todas incluídas em qualquer plano. Escolha uma
          para ver a tela.
        </SiteHeading>
        <div
          role="tablist"
          aria-label="Funcionalidades"
          className="flex gap-2 [scrollbar-width:thin] max-md:-mx-5 max-md:overflow-x-auto max-md:px-5 max-md:pt-0.5 max-md:pb-2.5 md:flex-wrap"
        >
          {FEATURES.map(({ id, name, icon }, index) => (
            <button
              key={id}
              ref={(tab) => {
                tabs.current[index] = tab;
              }}
              type="button"
              role="tab"
              id={tabId(id)}
              aria-selected={index === current}
              aria-controls="painel-func"
              tabIndex={index === current ? 0 : -1}
              onClick={() => setCurrent(index)}
              onKeyDown={onKeyDown}
              className={cn(
                'inline-flex h-[42px] flex-none items-center gap-2 rounded-full border px-3.5 text-[14px] font-medium whitespace-nowrap md:h-[46px] md:px-[18px] md:text-[15px]',
                index === current
                  ? 'border-site-navy bg-site-navy text-white'
                  : 'border-site-line bg-surface text-label hover:border-site-hover-line hover:bg-site-hover',
              )}
            >
              <Icon name={icon} />
              {name}
            </button>
          ))}
        </div>
        <div
          id="painel-func"
          role="tabpanel"
          aria-labelledby={tabId(feature.id)}
          tabIndex={0}
          className="flex flex-col gap-5 xl:flex-row xl:items-start xl:gap-12"
        >
          <div className="flex flex-col gap-3.5 xl:w-[340px] xl:flex-none xl:pt-2">
            <span className="text-[14px] text-subtle">
              {current + 1} de {FEATURES.length}
            </span>
            <h3 className="font-heading text-[22px] leading-[1.2] font-semibold tracking-[-0.4px] text-site-navy lg:text-[26px]">
              {feature.title}
            </h3>
            <p className="text-[16px] leading-[1.6] text-site-text lg:text-[17px]">
              {feature.text}
            </p>
            <ul className="flex flex-col gap-2.5 text-[15px]">
              {feature.points.map((point) => (
                <CheckItem key={point}>{point}</CheckItem>
              ))}
            </ul>
          </div>
          <figure className="flex min-w-0 flex-1 flex-col gap-2.5">
            <Miniature name={feature.miniature} />
            <figcaption className="text-[13px] text-subtle">
              Tela simplificada do sistema, com os dados fictícios da Clínica
              Modelo.
            </figcaption>
          </figure>
        </div>
        <div className="flex flex-col gap-4 rounded-3xl bg-site-sky px-5 py-6 md:flex-row md:items-center md:gap-6 md:px-9 md:py-[30px]">
          <div className="flex flex-1 flex-col gap-1.5">
            <p className="font-heading text-[22px] leading-[1.3] font-semibold text-site-navy">
              Veja tudo isso com a sua agenda
            </p>
            <p className="text-[16px] leading-normal text-label">
              7 dias com tudo liberado, sem cartão.
            </p>
          </div>
          <TrialLink size="lg" />
        </div>
      </div>
    </SiteSection>
  );
}

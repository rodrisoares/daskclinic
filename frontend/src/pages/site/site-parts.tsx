import type { ReactNode } from 'react';
import { BrandMark, BrandName } from '@/components/brand';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';

/** A largura do conteúdo do site. */
export function SiteWidth({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('mx-auto max-w-[1264px] px-5 md:px-8', className)}>
      {children}
    </div>
  );
}

const TONES = {
  white: 'bg-surface',
  gray: 'bg-surface-root',
  navy: 'site-on-navy bg-site-navy text-white',
};

export function SiteSection({
  id,
  titleId,
  tone,
  className,
  children,
}: {
  id?: string;
  titleId: string;
  tone: keyof typeof TONES;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn('py-[52px] lg:py-[104px]', TONES[tone], className)}
    >
      <SiteWidth>{children}</SiteWidth>
    </section>
  );
}

/** O título de uma seção e, ao lado no computador, o texto dela. */
export function SiteHeading({
  id,
  title,
  onNavy,
  children,
}: {
  id: string;
  title: string;
  onNavy?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:gap-12">
      <SiteTitle id={id} onNavy={onNavy} className="lg:flex-1">
        {title}
      </SiteTitle>
      <p
        className={cn(
          'text-[16px] leading-[1.6] lg:max-w-[440px] lg:flex-none lg:text-[18px]',
          onNavy ? 'text-site-on-navy' : 'text-site-text',
        )}
      >
        {children}
      </p>
    </div>
  );
}

export function SiteTitle({
  id,
  onNavy,
  className,
  children,
}: {
  id: string;
  onNavy?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className={cn(
        'font-heading text-[30px] leading-[1.15] font-semibold tracking-[-0.6px] lg:text-[46px] lg:leading-[1.08] lg:tracking-[-1.4px]',
        onNavy ? 'text-white' : 'text-site-navy',
        className,
      )}
    >
      {children}
    </h2>
  );
}

/** Um item com o sinal de "ok" na frente. */
export function CheckItem({
  icon = 'check',
  iconClassName = 'text-site-link',
  className,
  children,
}: {
  icon?: IconName;
  iconClassName?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li className={cn('flex items-start gap-2.5 leading-normal', className)}>
      <Icon
        name={icon}
        size={17}
        strokeWidth={2.2}
        className={cn('mt-0.5', iconClassName)}
      />
      <span>{children}</span>
    </li>
  );
}

/** O número de um passo, num círculo. */
export function StepNumber({
  onNavy,
  children,
}: {
  onNavy?: boolean;
  children: number;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex size-[30px] flex-none items-center justify-center rounded-full font-heading text-[14px] font-semibold text-white',
        onNavy ? 'border-[1.5px] border-site-hover-line' : 'bg-site-navy',
      )}
    >
      {children}
    </span>
  );
}

/** A marca, que leva ao alto da página. */
export function SiteBrand({ nameClassName }: { nameClassName?: string }) {
  return (
    <a
      href="#topo"
      aria-label="DaskClinic, início da página"
      className="flex flex-none items-center gap-2 self-start text-foreground no-underline lg:gap-2.5"
    >
      <BrandMark className="size-9 rounded-lg text-[19px]" />
      <BrandName className={cn('text-[21px]', nameClassName)} />
    </a>
  );
}

import { useState } from 'react';
import { Icon } from '@/components/icon';
import { cn } from '@/lib/utils';
import { useSiteAccess } from './site-access';
import { EnterLink, TrialLink } from './site-links';
import { SiteBrand, SiteWidth } from './site-parts';
import { SITE_SECTIONS } from './site-sections';

/** O alto do site. Nas telas estreitas, as seções ficam num menu. */
export function SiteHeader() {
  const [isOpen, setIsOpen] = useState(false);
  const { isSignedIn } = useSiteAccess();

  return (
    <header className="border-b border-surface-border bg-surface">
      <SiteWidth className="flex h-16 items-center gap-2 px-4 md:px-8 lg:h-[76px] lg:gap-10">
        <div className="flex">
          <SiteBrand
            // Nas telas mais estreitas, fica só o "D", para os botões caberem.
            nameClassName={
              isSignedIn ? 'max-[429px]:hidden' : 'max-[379px]:hidden'
            }
          />
        </div>
        <nav aria-label="Seções do site" className="ml-3 hidden gap-7 lg:flex">
          {SITE_SECTIONS.map(({ name, href }) => (
            <a
              key={href}
              href={href}
              className="px-0.5 py-2 text-[15px] font-medium text-label no-underline underline-offset-[6px] hover:text-site-link hover:underline"
            >
              {name}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2.5">
          <EnterLink variant="secondary" size="sm" className="max-lg:hidden" />
          <TrialLink size="sm" label="Teste grátis" />
        </div>
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls="menu-site"
          aria-label={isOpen ? 'Fechar o menu' : 'Abrir o menu'}
          onClick={() => setIsOpen(!isOpen)}
          className={cn(
            'flex size-11 flex-none items-center justify-center rounded-lg border border-site-line lg:hidden',
            isOpen && 'bg-site-sky',
          )}
        >
          <Icon name={isOpen ? 'close' : 'menu'} size={22} strokeWidth={2} />
        </button>
      </SiteWidth>
      {isOpen && (
        <nav
          id="menu-site"
          aria-label="Seções do site"
          className="flex flex-col border-t border-surface-border px-4 pt-2 pb-4 md:px-8 lg:hidden"
        >
          {SITE_SECTIONS.map(({ name, href }) => (
            <a
              key={href}
              href={href}
              onClick={() => setIsOpen(false)}
              className="flex min-h-12 items-center justify-between border-b border-surface-root text-[17px] font-medium text-foreground no-underline"
            >
              {name}
              <Icon
                name="chevronRight"
                strokeWidth={2}
                className="text-subtle"
              />
            </a>
          ))}
          <EnterLink variant="secondary" className="mt-3.5" />
        </nav>
      )}
    </header>
  );
}

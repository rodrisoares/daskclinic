import { Link } from 'react-router';
import { LegalLink } from '@/components/legal/legal-link';
import { useSiteAccess } from './site-access';
import { EnterLink, TrialLink } from './site-links';
import { SiteBrand, SiteSection, SiteTitle, SiteWidth } from './site-parts';
import { SITE_SECTIONS } from './site-sections';

/** O último convite para o teste. */
export function ClosingSection() {
  return (
    <SiteSection titleId="h-final" tone="navy" className="py-12 lg:py-20">
      <div className="flex flex-col gap-[22px] md:flex-row md:items-center md:gap-12">
        <div className="flex flex-1 flex-col gap-3">
          <SiteTitle id="h-final" onNavy>
            Teste com a sua equipe por 7 dias.
          </SiteTitle>
          <p className="text-[16px] leading-[1.6] text-site-on-navy lg:max-w-[600px] lg:text-[18px]">
            Sem cartão e com tudo liberado. No fim do teste, você escolhe o
            ciclo e paga por PIX.
          </p>
        </div>
        <div className="flex flex-col gap-3 md:flex-none lg:flex-row">
          <TrialLink variant="light" size="lg" className="px-[22px]" />
          <EnterLink variant="outline" size="lg" className="px-5" />
        </div>
      </div>
    </SiteSection>
  );
}

const LINK = 'inline-flex min-h-8 items-center text-[15px]';

export function SiteFooter() {
  const { isSignedIn, systemPath } = useSiteAccess();
  return (
    <footer className="bg-surface pt-9 pb-10 lg:pt-12 lg:pb-[52px]">
      <SiteWidth className="flex flex-col gap-[22px]">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-10">
          <div className="flex flex-1 flex-col gap-2">
            <SiteBrand />
            <span className="text-[14px] text-subtle">
              Sistema de gestão para clínicas de estética.
            </span>
          </div>
          <nav aria-label="Atalhos do rodapé">
            <ul className="grid grid-cols-2 gap-x-4 gap-y-3 md:flex md:flex-wrap md:gap-6">
              {[
                ...SITE_SECTIONS,
                { name: 'Segurança', href: '#seguranca' },
              ].map(({ name, href }) => (
                <li key={href}>
                  <a
                    href={href}
                    className={`${LINK} text-label no-underline hover:text-site-link`}
                  >
                    {name}
                  </a>
                </li>
              ))}
              <li>
                <Link
                  to={systemPath}
                  className={`${LINK} font-semibold text-site-link underline`}
                >
                  {isSignedIn ? 'Ir para o sistema' : 'Entrar'}
                </Link>
              </li>
            </ul>
          </nav>
        </div>
        <div className="h-px bg-surface-border" />
        <div className="flex flex-wrap items-center gap-x-[22px] gap-y-2.5 text-[14px] text-subtle">
          <LegalLink
            kind="TERMS_OF_USE"
            className="inline-flex min-h-8 items-center"
          />
          <LegalLink
            kind="PRIVACY_POLICY"
            className="inline-flex min-h-8 items-center"
          />
          <span>© 2026 DaskClinic</span>
        </div>
      </SiteWidth>
    </footer>
  );
}

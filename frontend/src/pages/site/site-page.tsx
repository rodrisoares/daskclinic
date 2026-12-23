import { useEffect } from 'react';
import { DifferenceSection } from './difference-section';
import { FaqSection } from './faq-section';
import { FeaturesSection } from './features-section';
import { HeroSection } from './hero-section';
import { SecuritySection } from './security-section';
import { ClosingSection, SiteFooter } from './site-footer';
import { SiteHeader } from './site-header';
import { TeamSection } from './team-section';
import { useSiteScroll } from './use-site-scroll';
import './site.css';

/** A página de vendas da DaskClinic. */
export default function SitePage() {
  useSiteScroll();
  useEffect(() => {
    document.title = 'DaskClinic · Sistema de gestão para clínicas de estética';
  }, []);

  return (
    <div
      id="topo"
      className="site-page overflow-x-clip bg-surface leading-[normal] text-foreground"
    >
      <SiteHeader />
      <main>
        <HeroSection />
        <FeaturesSection />
        <DifferenceSection />
        <TeamSection />
        <SecuritySection />
        <FaqSection />
        <ClosingSection />
      </main>
      <SiteFooter />
    </div>
  );
}

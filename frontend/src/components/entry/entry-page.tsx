import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BrandMark, BrandName } from '@/components/brand';
import { LegalLink } from '@/components/legal/legal-link';
import { SoonLink } from '@/components/soon-link';
import { SITE_PATH } from '@/lib/navigation/entry-paths';
import { cn } from '@/lib/utils';

const WIDTHS = {
  sm: 'max-w-[440px]',
  md: 'max-w-[460px]',
  lg: 'max-w-[520px]',
  xl: 'max-w-[560px]',
  blocked: 'max-w-[620px]',
  '2xl': 'max-w-[760px]',
};

interface EntryPageProps {
  /** O título da aba. */
  title: string;
  width?: keyof typeof WIDTHS;
  /** A marca leva ao site. */
  linkToSite?: boolean;
  /** Entre a marca e o cartão: quem está entrando. */
  top?: ReactNode;
  children: ReactNode;
}

/** A moldura das telas de antes de entrar: a marca, o cartão e o rodapé. */
export function EntryPage({
  title,
  width = 'sm',
  linkToSite,
  top,
  children,
}: EntryPageProps) {
  useEffect(() => {
    document.title = `${title} · DaskClinic`;
  }, [title]);

  const brand = (
    <>
      <BrandMark className="size-9 rounded-lg text-[19px]" />
      <BrandName className="text-[21px]" />
    </>
  );
  return (
    <div className="flex min-h-svh flex-col items-center bg-surface-root px-3.5 pt-5 pb-7 md:px-6">
      <div className="my-6 flex-none">
        {linkToSite ? (
          <Link
            to={SITE_PATH}
            aria-label="DaskClinic: ir para o site"
            className="flex items-center gap-2.5 text-foreground no-underline"
          >
            {brand}
          </Link>
        ) : (
          <div className="flex items-center gap-2.5">{brand}</div>
        )}
      </div>
      {top}
      <main
        className={cn(
          // Aqui os campos de uma linha são um pouco mais altos.
          'flex w-full flex-col gap-5 rounded-[18px] border border-surface-border bg-surface px-5 py-7 shadow-entry md:px-9 md:py-8 [--control-height:2.75rem]',
          WIDTHS[width],
        )}
      >
        {children}
      </main>
      <footer className="mt-auto flex flex-wrap justify-center gap-x-5 gap-y-2 pt-7 text-[13px] text-muted-foreground">
        <LegalLink kind="TERMS_OF_USE" />
        <LegalLink kind="PRIVACY_POLICY" />
        <SoonLink>Ajuda</SoonLink>
        <span>© 2026 DaskClinic</span>
      </footer>
    </div>
  );
}

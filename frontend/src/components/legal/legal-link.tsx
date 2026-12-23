import type { ReactNode } from 'react';
import type { LegalKind } from '@/lib/legal/legal-api';
import { LEGAL_DOCUMENTS } from '@/lib/legal/legal-documents';
import { cn } from '@/lib/utils';

/** O link para o texto de um documento. Abre em outra aba, e a tela atual fica. */
export function LegalLink({
  kind,
  className,
  children,
}: {
  kind: LegalKind;
  className?: string;
  children?: ReactNode;
}) {
  const { name, path } = LEGAL_DOCUMENTS[kind];
  return (
    <a
      href={path}
      target="_blank"
      rel="noopener"
      className={cn('text-link underline hover:no-underline', className)}
    >
      {children ?? name}
      <span className="sr-only"> (abre em outra aba)</span>
    </a>
  );
}

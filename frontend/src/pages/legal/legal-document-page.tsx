import { useQuery } from '@tanstack/react-query';
import { EntryPage } from '@/components/entry/entry-page';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { TextSkeleton } from '@/components/ui/skeleton';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { legalApi } from '@/lib/legal/legal-api';
import type { LegalKind } from '@/lib/legal/legal-api';
import {
  LEGAL_DOCUMENTS,
  parseSections,
  sinceEffective,
} from '@/lib/legal/legal-documents';

/** O texto em vigor de um documento, aberto a qualquer pessoa. */
export function LegalDocumentPage({ kind }: { kind: LegalKind }) {
  const { name } = LEGAL_DOCUMENTS[kind];
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['legal-document', kind],
    queryFn: () => legalApi.document(kind),
  });
  const isMissing = error instanceof ApiError && error.status === 404;

  return (
    <EntryPage title={name} width="2xl">
      <div className="flex flex-col gap-1.5">
        <h1 className="font-heading text-2xl leading-[1.3] font-semibold">
          {name}
        </h1>
        {data && (
          <p className="text-sm text-subtle">
            Versão {data.version} · {sinceEffective(data.effectiveAt)}
          </p>
        )}
      </div>
      {data ? (
        <>
          {data.isProvisional && (
            <Notice tone="warning">
              Texto provisório, até a revisão jurídica.
            </Notice>
          )}
          {parseSections(data.body).map(({ title, paragraphs }, index) => (
            <section key={index} className="flex flex-col gap-2">
              {title && (
                <h2 className="text-[17px] leading-[1.35] font-semibold">
                  {title}
                </h2>
              )}
              {paragraphs.map((text, line) => (
                <p
                  key={line}
                  className="text-[15px] leading-[1.65] wrap-anywhere text-label"
                >
                  {text}
                </p>
              ))}
            </section>
          ))}
        </>
      ) : error ? (
        <ErrorState
          description={errorMessage(error)}
          retrying={isFetching}
          onRetry={isMissing ? undefined : () => void refetch()}
        />
      ) : (
        <TextSkeleton lines={8} />
      )}
    </EntryPage>
  );
}

import { errorMessage } from '@/lib/api/api-error';
import { ErrorState } from './screen-state';

/** A falha ao abrir a tela, com o botão de tentar de novo. */
export function LoadFailure({
  query,
}: {
  query: { error: unknown; isFetching: boolean; refetch: () => unknown };
}) {
  return (
    <div className="rounded-[14px] border border-surface-border bg-surface">
      <ErrorState
        description={errorMessage(query.error)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    </div>
  );
}

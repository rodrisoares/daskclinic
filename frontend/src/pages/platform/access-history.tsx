import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { shortPlatformDate } from '@/lib/platform/platform-days';
import { joinNames } from '@/lib/session/person';
import { accessHistoryKey, supportApi } from '@/lib/support/support-api';
import type { PastAccess } from '@/lib/support/support-api';
import { lastedText, viewedText } from '@/lib/support/support-texts';

const PAGE = 20;
/** Quantos aparecem ao lado da entrada. */
const SHORT = 5;

/** Quem foi visto duas vezes aparece uma. */
const seenIn = ({ viewed }: PastAccess) =>
  joinNames([...new Set(viewed.map(viewedText))]);

function AccessItem({
  access,
  now,
  short,
}: {
  access: PastAccess;
  now: number;
  short: boolean;
}) {
  const { staffName, startedAt, minutes, wasUnlocked, reason } = access;
  const how = wasUnlocked ? 'com alterações liberadas' : 'só leitura';
  const lasted = minutes === null ? 'em andamento' : lastedText(minutes);
  const title = `${shortPlatformDate(startedAt, now)} · ${staffName}`;
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-surface-border px-3 py-2.5 text-[13px] leading-[1.45] wrap-anywhere">
      {short ? (
        <strong className="font-semibold">
          {title} · {lasted}
        </strong>
      ) : (
        <span className="flex items-start justify-between gap-2">
          <strong className="min-w-0 font-semibold">{title}</strong>
          <StatusTag tone={wasUnlocked ? 'warning' : 'neutral'}>
            {wasUnlocked ? 'Com alterações' : 'Só leitura'}
          </StatusTag>
        </span>
      )}
      <span className="text-label">
        {short
          ? `Vendo como ${seenIn(access)}, ${how} · ${reason}`
          : `Vendo como ${seenIn(access)}${minutes === null ? ', em andamento' : ` por ${lasted}`} · motivo: ${reason}`}
      </span>
    </li>
  );
}

/** Os acessos do suporte a uma clínica, do mais novo para o mais antigo. */
export function AccessHistory({
  clinicId,
  now,
  short = false,
}: {
  clinicId: string;
  now: number;
  /** Só os últimos, sem "Carregar mais". */
  short?: boolean;
}) {
  const [limit, setLimit] = useState(short ? SHORT : PAGE);
  const query = useQuery({
    queryKey: [...accessHistoryKey(clinicId), limit],
    queryFn: ({ signal }) => supportApi.history(clinicId, limit, signal),
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
  const { data } = query;
  if (!data) {
    if (query.isError) return <LoadFailure query={query} />;
    return (
      <>
        <LoadingLabel />
        <Skeleton className="h-[66px] rounded-lg" />
      </>
    );
  }
  const { items, total } = data;
  if (items.length === 0) {
    return (
      <p className="text-sm text-subtle">Nenhum acesso do suporte até agora.</p>
    );
  }
  return (
    <>
      <ul className="flex flex-col gap-2">
        {items.map((access) => (
          <AccessItem key={access.id} {...{ access, now, short }} />
        ))}
      </ul>
      {!short && items.length < total && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            className="max-md:h-11"
            loading={query.isPlaceholderData && query.isFetching}
            onClick={() => setLimit(items.length + PAGE)}
          >
            Carregar mais
          </Button>
          <span className="text-[13px] text-subtle">
            Mostrando {items.length} de {total}
          </span>
        </div>
      )}
    </>
  );
}

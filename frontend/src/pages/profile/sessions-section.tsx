import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { DataTable } from '@/components/data-table/data-table';
import type { Column } from '@/components/data-table/columns';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { accountApi, SESSIONS_KEY } from '@/lib/account/account-api';
import type { AccountSession } from '@/lib/account/account-api';
import { activityText } from '@/lib/account/activity-text';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { deviceText } from '@/lib/session/device-text';
import { SectionCard } from './section-card';

const ALL = 'all';

/** Onde a conta está aberta, com o "Encerrar" de cada aparelho. */
export function SessionsSection() {
  const client = useQueryClient();
  const notify = useNotify();
  const now = useNow();
  const messageRef = useRef<HTMLParagraphElement>(null);
  const [message, setMessage] = useState('');
  /** A sessão que está sendo encerrada, ou todas as outras. */
  const [ending, setEnding] = useState<string | null>(null);
  const query = useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: ({ signal }) => accountApi.sessions(signal),
    // O aparelho novo aparece ao abrir a seção, sem esperar 1 minuto.
    staleTime: 0,
  });
  const { data } = query;
  const hasOthers = data?.some(({ current }) => !current) ?? false;

  const end = async (target: string, action: () => Promise<string>) => {
    if (ending) return;
    setEnding(target);
    setMessage('');
    try {
      const done = await action();
      await client.cancelQueries({ queryKey: SESSIONS_KEY });
      client.setQueryData<AccountSession[]>(SESSIONS_KEY, (sessions) =>
        sessions?.filter(
          ({ id, current }) => current || (target !== ALL && id !== target),
        ),
      );
      setMessage(done);
      // O botão clicado sumiu: o foco não pode voltar ao começo da página.
      messageRef.current?.focus();
    } catch (error) {
      notify.apiError(error);
      // Ela pode ter terminado sozinha ou em outro aparelho.
      if (error instanceof ApiError && error.code === 'NOT_FOUND') {
        void client.invalidateQueries({ queryKey: SESSIONS_KEY });
      }
    } finally {
      setEnding(null);
    }
  };

  const columns: Column<AccountSession>[] = [
    {
      id: 'device',
      header: 'Aparelho',
      cell: (session) => (
        <span className="flex items-center gap-2.5">
          <span className="flex size-[34px] flex-none items-center justify-center rounded-lg bg-tag-neutral-bg text-label">
            <Icon
              name={
                session.device === 'Mobile' || session.device === 'Tablet'
                  ? 'phone'
                  : 'monitor'
              }
            />
          </span>
          <span className="flex min-w-0 flex-col items-start gap-0.5 font-medium">
            {deviceText(session)}
            {session.current && (
              <StatusTag tone="success" className="px-2 py-px font-semibold">
                Este aparelho
              </StatusTag>
            )}
          </span>
        </span>
      ),
      sortValue: deviceText,
    },
    {
      id: 'ip',
      header: 'Endereço (IP)',
      cell: ({ ip }) => <span className="wrap-anywhere">{ip ?? '—'}</span>,
      sortValue: ({ ip }) => ip,
    },
    {
      id: 'activity',
      header: 'Última atividade',
      cell: ({ current, lastActivityAt }) =>
        current ? 'Agora' : activityText(lastActivityAt, now),
      // A deste aparelho é sempre a mais recente.
      sortValue: ({ current, lastActivityAt }) =>
        current ? Number.MAX_SAFE_INTEGER : Date.parse(lastActivityAt),
    },
    {
      id: 'actions',
      kind: 'actions',
      cell: (session) =>
        !session.current && (
          <Button
            variant="secondary"
            size="md"
            className="px-3 text-error-text"
            aria-label={`Encerrar a sessão: ${deviceText(session)}`}
            loading={ending === session.id}
            onClick={() =>
              void end(session.id, async () => {
                await accountApi.endSession(session.id);
                return `Sessão encerrada: ${deviceText(session)}.`;
              })
            }
          >
            Encerrar
          </Button>
        ),
    },
  ];

  return (
    <SectionCard
      title="Sessões e aparelhos"
      description="Onde a sua conta está conectada agora. Encerre o que você não reconhece."
    >
      <div className="overflow-hidden rounded-xl border border-surface-border">
        <DataTable
          caption="Sessões abertas"
          columns={columns}
          rows={data ?? []}
          rowKey={({ id }) => id}
          defaultSort={{ column: 'activity', direction: 'desc' }}
          loading={query.isPending}
          error={
            !data && query.isError
              ? {
                  description: errorMessage(query.error),
                  retrying: query.isFetching,
                  onRetry: () => void query.refetch(),
                }
              : undefined
          }
          minWidth={560}
          empty={null}
        />
      </div>
      <p
        ref={messageRef}
        tabIndex={-1}
        aria-live="polite"
        className="min-h-5 text-[13px] text-success-text outline-none"
      >
        {message}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-overlay-divider pt-3.5">
        <Button
          variant="secondary"
          className="px-3 text-error-text"
          disabled={!hasOthers}
          loading={ending === ALL}
          onClick={() =>
            void end(ALL, async () => {
              const { ended } = await accountApi.endOtherSessions();
              return `${ended} ${ended === 1 ? 'sessão encerrada' : 'sessões encerradas'}. Só este aparelho continua conectado.`;
            })
          }
        >
          <Icon name="logout" size={16} strokeWidth={2} />
          Encerrar todas as outras sessões
        </Button>
        <span className="text-[13px] text-subtle">
          Sem "manter conectado", a sessão termina depois de 12 horas sem uso.
        </span>
      </div>
    </SectionCard>
  );
}

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/screen-state';
import { TextSkeleton } from '@/components/ui/skeleton';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage } from '@/lib/api/api-error';
import { api, MAX_BODY_BYTES } from '@/lib/api/client';
import { formatDateTime } from '@/lib/format/format';
import { Card, Example } from './section';

interface Ping {
  db: 'up' | 'down';
  timestamp: string;
}

function BrokenScreen(): never {
  throw new Error('Tela quebrada de propósito na página de componentes.');
}

/** Uma busca de verdade e cada tipo de erro, para ver o que a pessoa vê. */
export function ApiSection() {
  const notify = useNotify();
  const [broken, setBroken] = useState(false);
  const ping = useQuery({
    queryKey: ['ping'],
    queryFn: ({ signal }) => api.get<Ping>('/ping', { signal }),
  });
  const sendTooMuch = () =>
    api
      .post('/client-errors', { message: 'x'.repeat(MAX_BODY_BYTES) })
      .catch((error: unknown) => notify.error(errorMessage(error)));

  if (broken) return <BrokenScreen />;
  return (
    <Card>
      <Example title="Uma busca" className="flex-col items-stretch">
        {/* O dado vem antes: uma nova busca que falha não o tira da tela. */}
        {ping.data ? (
          <p className="text-sm">
            A API respondeu em {formatDateTime(new Date(ping.data.timestamp))},
            com o banco {ping.data.db === 'up' ? 'no ar' : 'fora do ar'}.
          </p>
        ) : ping.isError ? (
          <ErrorState
            description={errorMessage(ping.error)}
            onRetry={() => void ping.refetch()}
            retrying={ping.isFetching}
          />
        ) : (
          <TextSkeleton />
        )}
      </Example>
      <Example title="Erros de propósito: os dois últimos vão para o registro de erros">
        <Button variant="secondary" onClick={() => void sendTooMuch()}>
          Mandar mais de 1 MB
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            throw new Error('Erro solto de propósito.');
          }}
        >
          Erro que não derruba a tela
        </Button>
        <Button variant="secondary" onClick={() => setBroken(true)}>
          Quebrar a página
        </Button>
      </Example>
    </Card>
  );
}

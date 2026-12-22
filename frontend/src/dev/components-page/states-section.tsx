import type { ReactNode } from 'react';
import { useState } from 'react';
import {
  CrashState,
  EmptyState,
  ErrorState,
} from '@/components/ui/screen-state';
import { Button } from '@/components/ui/button';
import { FormSkeleton, TextSkeleton } from '@/components/ui/skeleton';
import { Card } from './section';

function Titled({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <h3 className="text-[13px] font-medium text-subtle">{title}</h3>
      {children}
    </Card>
  );
}

export function StatesSection() {
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    setTimeout(() => setRetrying(false), 1500);
  };
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Titled title="Vazio">
        <EmptyState
          title="Nenhum chamado aqui"
          description="Mude os filtros ou a busca para ver mais chamados."
        />
      </Titled>
      <Titled title="Erro ao carregar">
        <ErrorState onRetry={retry} retrying={retrying} />
      </Titled>
      <Titled title="Tela que quebrou">
        <CrashState code="K7M2-9QXA" at={new Date(2026, 11, 21, 14, 5)}>
          <Button>Tentar de novo</Button>
          <Button variant="secondary">Ir para o início</Button>
        </CrashState>
      </Titled>
      <Titled title="Formulário carregando">
        <FormSkeleton fields={3} />
      </Titled>
      <Titled title="Texto carregando">
        <TextSkeleton />
      </Titled>
    </div>
  );
}

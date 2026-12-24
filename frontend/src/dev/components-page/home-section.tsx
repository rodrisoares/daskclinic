import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { Numbers, SoonCard } from '@/pages/home/home-parts';

export function HomeSection() {
  return (
    <div className="flex flex-col gap-4">
      <Numbers
        label="Números de exemplo"
        titles={['Atendimentos hoje', 'Previsto para hoje', 'Faltas hoje']}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <SectionCard icon="funnel" title="Conversão das avaliações">
          <p className="text-sm text-label">O conteúdo do cartão.</p>
        </SectionCard>
        <SectionCard
          icon="tag"
          title="Com linha e ação"
          subtitle="Uma frase menor embaixo do título."
          action={<StatusTag tone="success">Em vigor</StatusTag>}
        >
          <p className="text-sm text-label">O conteúdo do cartão.</p>
        </SectionCard>
        <SoonCard icon="wallet" iconTone="success" title="Caixa do dia" />
        <SoonCard icon="gift" iconTone="rosa" title="Aniversariantes" />
      </div>
    </div>
  );
}

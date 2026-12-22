import { useState } from 'react';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Card, Example } from './section';

const VARIANTS = [
  { variant: 'primary', label: 'Salvar' },
  { variant: 'secondary', label: 'Cancelar' },
  { variant: 'danger', label: 'Desativar agora' },
  { variant: 'link', label: 'Ver tudo' },
] as const;

const SIZES = [
  { size: 'lg', title: 'Grande (40 px)' },
  { size: 'md', title: 'Médio (38 px)' },
  { size: 'sm', title: 'Pequeno (34 px), o das tabelas' },
] as const;

export function ButtonsSection() {
  const [saving, setSaving] = useState(false);
  return (
    <Card>
      {SIZES.map(({ size, title }) => (
        <Example key={size} title={title}>
          {VARIANTS.map(({ variant, label }) => (
            <Button key={variant} variant={variant} size={size}>
              {label}
            </Button>
          ))}
        </Example>
      ))}
      <Example title="Com ícone">
        <Button>
          <Icon name="plus" strokeWidth={2} />
          Novo agendamento
        </Button>
      </Example>
      <Example title="Desativado">
        {VARIANTS.map(({ variant, label }) => (
          <Button key={variant} variant={variant} disabled>
            {label}
          </Button>
        ))}
      </Example>
      <Example title="Trabalhando">
        <Button loading={saving} loadingText="Salvando...">
          Salvar
        </Button>
        <Button
          variant="secondary"
          aria-pressed={saving}
          onClick={() => setSaving(!saving)}
        >
          {saving ? 'Parar' : 'Mostrar o botão salvando'}
        </Button>
      </Example>
    </Card>
  );
}

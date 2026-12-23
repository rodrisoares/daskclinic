import { useState } from 'react';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { Card, Example } from './section';

const VIEWS = [
  { value: 'cards', label: 'Cartões' },
  { value: 'table', label: 'Tabela' },
] as const;

const FILTERS = [
  { value: 'all', label: 'Todas (10)' },
  { value: 'active', label: 'Ativas' },
  { value: 'invites', label: 'Convites' },
] as const;

export function ChoicesSection() {
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [filter, setFilter] = useState<'all' | 'active' | 'invites'>('all');
  const [on, setOn] = useState(true);
  return (
    <Card>
      <Example title="Modo de ver">
        <Segmented
          label="Modo de ver"
          options={VIEWS}
          value={view}
          onChange={setView}
        />
      </Example>
      <Example title="Filtro curto">
        <Segmented
          label="Filtro curto"
          size="sm"
          options={FILTERS}
          value={filter}
          onChange={setFilter}
        />
      </Example>
      <Example title="Chave, fora de um formulário">
        <Switch
          on={on}
          aria-label="Chave de exemplo"
          onClick={() => setOn(!on)}
        />
        <Switch on={false} disabled aria-label="Chave desligada" />
      </Example>
    </Card>
  );
}

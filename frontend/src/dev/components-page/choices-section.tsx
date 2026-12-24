import { useState } from 'react';
import { SearchFilter, SelectFilter } from '@/components/ui/filter-fields';
import { FilterPills } from '@/components/ui/filter-pills';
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

const PILLS = [
  { value: 'all', label: 'Todas', count: 151 },
  { value: 'trial', label: 'Em teste', count: 12 },
  { value: 'blocked', label: 'Bloqueada', count: 1 },
] as const;

const CYCLES = [
  { value: '', label: 'Todos' },
  { value: 'MONTHLY', label: 'Mensal' },
  { value: 'ANNUAL', label: 'Anual' },
] as const;

export function ChoicesSection() {
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [filter, setFilter] = useState<'all' | 'active' | 'invites'>('all');
  const [pill, setPill] = useState<(typeof PILLS)[number]['value']>('all');
  const [search, setSearch] = useState('');
  const [cycle, setCycle] = useState<(typeof CYCLES)[number]['value']>('');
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
      <Example title="Pílulas de um filtro, com quantos há">
        <FilterPills
          label="Situação de exemplo"
          options={PILLS}
          value={pill}
          onChange={setPill}
        />
      </Example>
      <Example title="Busca e lista de um filtro, fora de um formulário">
        <SearchFilter
          label="Busca de exemplo"
          placeholder="Nome da clínica"
          value={search}
          onChange={setSearch}
        />
        <SelectFilter
          label="Ciclo de exemplo"
          options={CYCLES}
          value={cycle}
          onChange={setCycle}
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

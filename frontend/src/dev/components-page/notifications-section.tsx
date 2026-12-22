import { useState } from 'react';
import { BatchBar } from '@/components/notifications/batch-bar';
import { CategoryIcon } from '@/components/notifications/category-icon';
import { NotificationRow } from '@/components/notifications/notification-row';
import { UnreadCount } from '@/components/notifications/unread-count';
import { useNotify } from '@/hooks/use-notify';
import { PROFILE_NOTIFICATIONS } from '@/lib/notifications/notification-categories';
import { PLATFORM_TIME_ZONE } from '@/lib/notifications/notification-times';
import type { NotificationView } from '@/lib/notifications/notifications-api';
import { Card, Example } from './section';

const NOW = Date.now();
const MINUTE = 60_000;
const at = (minutes: number) => new Date(NOW + minutes * MINUTE).toISOString();

const EXAMPLES: NotificationView[] = [
  {
    id: 'novo',
    category: 'stock',
    title: 'Estoque baixo',
    body: 'Toxina botulínica 100U: 2 frascos, abaixo do mínimo de 3.',
    link: '/app/estoque',
    screen: 'Estoque',
    isFixed: false,
    isRead: false,
    snoozedUntil: null,
    createdAt: at(-4),
  },
  {
    id: 'fixo',
    category: 'security',
    title: 'Segurança',
    body: 'Novo acesso pelo Chrome no Windows.',
    link: '/app/meu-perfil',
    screen: 'Meu perfil',
    isFixed: true,
    isRead: true,
    snoozedUntil: null,
    createdAt: at(-90),
  },
  {
    id: 'adiado',
    category: 'schedule',
    title: 'Paciente chegou',
    body: 'Juliana Prado chegou para as 09:00, com você.',
    link: '/app/agenda',
    screen: 'Agenda do dia',
    isFixed: false,
    isRead: false,
    snoozedUntil: at(120),
    createdAt: at(-20),
  },
];

const ICONS = [
  ...new Set(
    Object.values(PROFILE_NOTIFICATIONS).flatMap((item) => item.categories),
  ),
];

export function NotificationsSection() {
  const notify = useNotify();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const act = () => {
    setSelectedIds([]);
    notify.success('Pronto.', {
      label: 'Desfazer',
      onClick: () => notify.success('Pronto, desfeito.'),
    });
  };
  const selected = EXAMPLES.filter(({ id }) => selectedIds.includes(id));

  return (
    <Card>
      <Example title="Ícones dos tipos e não lidos de cada clínica">
        {ICONS.map((category) => (
          <CategoryIcon key={category} category={category} />
        ))}
        <UnreadCount count={3} />
        <UnreadCount count={120} />
      </Example>
      <Example
        title="Linhas da central: novo, fixo e adiado. Marcar uma abre a barra, e o aviso curto aparece acima dela"
        className="flex-col items-stretch"
      >
        <ul>
          {EXAMPLES.map((item) => (
            <NotificationRow
              key={item.id}
              item={item}
              now={NOW}
              timeZone={PLATFORM_TIME_ZONE}
              selected={selectedIds.includes(item.id)}
              onSelect={() =>
                setSelectedIds((ids) =>
                  ids.includes(item.id)
                    ? ids.filter((id) => id !== item.id)
                    : [...ids, item.id],
                )
              }
              onRead={act}
              onSnooze={act}
              onCancelSnooze={act}
              onRemove={act}
            />
          ))}
        </ul>
        {selected.length > 0 && (
          <BatchBar
            selected={selected}
            snoozedTab={false}
            timeZone={PLATFORM_TIME_ZONE}
            onRead={act}
            onSnooze={act}
            onCancelSnooze={act}
            onRemove={act}
            onClear={() => setSelectedIds([])}
          />
        )}
      </Example>
    </Card>
  );
}

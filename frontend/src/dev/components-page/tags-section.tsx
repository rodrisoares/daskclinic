import { APPOINTMENT_STATUSES } from '@/components/ui/appointment-status';
import type { AppointmentStatus } from '@/components/ui/appointment-status';
import { AppointmentTag, StatusTag } from '@/components/ui/status-tag';
import { Card, Example } from './section';

const TONES = [
  { tone: 'neutral', label: 'Rascunho' },
  { tone: 'success', label: 'Ativo' },
  { tone: 'warning', label: 'Pendente' },
  { tone: 'danger', label: 'Vencido' },
  { tone: 'info', label: 'Convite enviado' },
] as const;

const STATUSES = Object.keys(APPOINTMENT_STATUSES) as AppointmentStatus[];

export function TagsSection() {
  return (
    <Card>
      <Example title="Situação de um agendamento">
        {STATUSES.map((status) => (
          <AppointmentTag key={status} status={status} />
        ))}
      </Example>
      <Example title="As outras situações, por tom">
        {TONES.map(({ tone, label }) => (
          <StatusTag key={tone} tone={tone}>
            {label}
          </StatusTag>
        ))}
      </Example>
    </Card>
  );
}

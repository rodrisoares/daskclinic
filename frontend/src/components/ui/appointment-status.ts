/** As situações de um agendamento, com o nome e as cores da agenda. */
export const APPOINTMENT_STATUSES = {
  requested: {
    label: 'Solicitado',
    className: 'bg-status-solicitado-bg text-status-solicitado-text',
  },
  scheduled: {
    label: 'Agendado',
    className: 'bg-status-agendado-bg text-status-agendado-text',
  },
  confirmed: {
    label: 'Confirmado',
    className: 'bg-status-confirmado-bg text-status-confirmado-text',
  },
  arrived: {
    label: 'Chegou',
    className: 'bg-status-chegou-bg text-status-chegou-text',
  },
  inProgress: {
    label: 'Em atendimento',
    className: 'bg-status-em-atendimento-bg text-status-em-atendimento-text',
  },
  finished: {
    label: 'Finalizado',
    className: 'bg-status-finalizado-bg text-status-finalizado-text',
  },
  noShow: {
    label: 'Faltou',
    className: 'bg-status-faltou-bg text-status-faltou-text',
  },
  canceled: {
    label: 'Cancelado',
    className: 'bg-status-cancelado-bg text-status-cancelado-text line-through',
  },
} as const;

export type AppointmentStatus = keyof typeof APPOINTMENT_STATUSES;

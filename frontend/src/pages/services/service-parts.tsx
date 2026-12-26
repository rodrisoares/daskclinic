import { useController } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import { ColorDots } from '@/components/ui/color-dots';
import { agendaTime } from '@/lib/services/service-draft';
import type { AgendaPart, ServiceValues } from '@/lib/services/service-draft';
import { cn } from '@/lib/utils';

/** A cor da faixa do agendamento. */
export function ServiceColorPicker<Output>({
  control,
}: {
  control: Control<ServiceValues, unknown, Output>;
}) {
  const {
    field: { value, onChange },
  } = useController({ control, name: 'color' });
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-label">Cor na agenda</span>
      <ColorDots
        label="Cor do serviço na agenda"
        value={value}
        onChange={onChange}
      />
      <span className="text-xs leading-[1.45] text-muted-foreground">
        É a faixa do agendamento na agenda, ao lado da cor da profissional.
      </span>
    </div>
  );
}

const TONES: Record<AgendaPart['tone'], string> = {
  service: 'bg-brand text-brand-foreground',
  wait: 'bg-brand-soft text-info-text',
  prep: 'bg-tag-neutral-bg text-tag-neutral-text',
};

/** Quanto tempo a agenda reserva, em barra e em texto. */
export function AgendaTimeBar(props: Parameters<typeof agendaTime>[0]) {
  const { parts, text } = agendaTime(props);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-semibold">
        Como fica na agenda (padrão)
      </span>
      <div
        aria-hidden="true"
        className="flex h-[30px] overflow-hidden rounded-md border border-button-secondary-border"
      >
        {parts.map(({ minutes, label, tone }, index) => (
          <span
            key={index}
            style={{ flexGrow: minutes }}
            className={cn(
              'flex min-w-0 basis-0 items-center justify-center overflow-hidden text-[11px] font-semibold whitespace-nowrap',
              TONES[tone],
            )}
          >
            {label}
          </span>
        ))}
      </div>
      <p role="status" className="text-[13px] leading-[1.45] text-label">
        {text}
      </p>
    </div>
  );
}

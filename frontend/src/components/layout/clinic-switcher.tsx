import { Popover } from '@base-ui/react/popover';
import { Icon } from '@/components/icon';
import { usePanelOpen } from '@/hooks/use-panel-open';
import type { Clinic } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';

interface ClinicSwitcherProps {
  clinics: Clinic[];
  clinic: Clinic;
  onSelect: (clinicId: string) => void;
}

/** A clínica atual. Só quem tem mais de uma ganha o botão para trocar. */
export function ClinicSwitcher({
  clinics,
  clinic,
  onSelect,
}: ClinicSwitcherProps) {
  const [open, setOpen] = usePanelOpen();
  const box =
    'flex h-[38px] max-w-[240px] items-center gap-2 rounded-md border border-control-border bg-control px-3 text-sm font-medium text-foreground';

  if (clinics.length < 2) {
    return (
      <span className={box}>
        <span className="truncate">{clinic.name}</span>
      </span>
    );
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`${clinic.name}, trocar de clínica`}
        className={cn(
          box,
          'data-popup-open:border-brand data-popup-open:ring-3 data-popup-open:ring-surface-active',
        )}
      >
        <span className="truncate">{clinic.name}</span>
        <Icon
          name="chevronDown"
          size={16}
          className={cn(open && 'rotate-180')}
        />
      </Popover.Trigger>
      <FloatingPanel
        label="Suas clínicas"
        side="bottom"
        align="start"
        sideOffset={8}
        className="w-[330px]"
      >
        <p className="px-2.5 pt-2 pb-1.5 text-xs text-muted-foreground">
          Suas clínicas
        </p>
        <ul>
          {clinics.map((item) => {
            const selected = item.id === clinic.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => {
                    onSelect(item.id);
                    setOpen(false);
                  }}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-md p-2.5 text-left -outline-offset-2',
                    selected ? 'bg-surface-active' : 'hover:bg-nav-hover',
                  )}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span
                      className={cn(
                        'font-medium',
                        selected && 'text-nav-active-text',
                      )}
                    >
                      {item.name}
                    </span>
                    <span className="text-xs text-nav-text">{item.role}</span>
                  </span>
                  {selected && (
                    <Icon
                      name="check"
                      size={16}
                      strokeWidth={2}
                      className="text-nav-active-text"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}

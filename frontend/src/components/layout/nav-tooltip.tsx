import { Tooltip } from '@base-ui/react/tooltip';
import type { ReactElement } from 'react';

interface NavTooltipProps {
  label: string;
  /** Some enquanto a lista do item está aberta. */
  disabled?: boolean;
  children: ReactElement;
}

/** O nome do item do menu recolhido, ao passar o mouse ou focar pelo teclado. */
export function NavTooltip({ label, disabled, children }: NavTooltipProps) {
  return (
    <Tooltip.Root disabled={disabled}>
      <Tooltip.Trigger delay={0} render={children} />
      <Tooltip.Portal>
        <Tooltip.Positioner side="right" sideOffset={10} className="z-50">
          <Tooltip.Popup
            aria-hidden="true"
            className="rounded-sm bg-surface-inverse px-[9px] py-[5px] text-xs font-medium whitespace-nowrap text-white shadow-[0_4px_12px_rgb(16_24_40/20%)]"
          >
            {label}
          </Tooltip.Popup>
        </Tooltip.Positioner>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

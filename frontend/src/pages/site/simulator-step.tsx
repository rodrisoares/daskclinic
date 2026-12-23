import type { ReactNode } from 'react';
import { StepNumber } from './site-parts';

/** O título de um passo do simulador, com o número dele. */
export function SimulatorStep({
  number,
  children,
}: {
  number: number;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <StepNumber>{number}</StepNumber>
      <h3 className="font-heading text-[19px] font-semibold text-site-navy lg:text-[21px]">
        {children}
      </h3>
    </div>
  );
}

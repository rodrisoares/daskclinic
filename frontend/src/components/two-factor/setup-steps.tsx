import { cn } from '@/lib/utils';

export type SetupStep = 'qr' | 'code' | 'codes';

const STEPS: { id: SetupStep; label: string }[] = [
  { id: 'qr', label: 'Ler o QR code' },
  { id: 'code', label: 'Digitar o código' },
  { id: 'codes', label: 'Guardar os códigos' },
];

/** As três etapas de ativar a verificação, com a atual marcada. */
export function SetupSteps({ current }: { current: SetupStep }) {
  const at = STEPS.findIndex(({ id }) => id === current);
  return (
    <ol
      aria-label="Etapas da configuração"
      className="flex flex-wrap justify-center gap-1.5"
    >
      {STEPS.map(({ id, label }, index) => (
        <li
          key={id}
          aria-current={index === at ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2 rounded-full py-[5px] pr-3 pl-[5px] text-[13px]',
            index === at && 'bg-tag-info-bg font-semibold text-tag-info-text',
            index < at && 'bg-tag-success-bg text-tag-success-text',
            index > at && 'bg-tag-neutral-bg text-subtle',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex size-[22px] items-center justify-center rounded-full text-xs font-bold',
              index === at ? 'bg-brand text-brand-foreground' : 'bg-surface',
            )}
          >
            {index + 1}
          </span>
          {label}
          {index < at && <span className="sr-only">, feita</span>}
        </li>
      ))}
    </ol>
  );
}

import { cn } from '@/lib/utils';

export type SetupStep = 'qr' | 'code' | 'codes';

const STEPS: SetupStep[] = ['qr', 'code', 'codes'];

/** Os textos mudam entre a configuração da entrada e a do Meu perfil. */
const VARIANTS = {
  entry: {
    label: 'Etapas da configuração',
    code: 'Digitar o código',
    className: 'justify-center',
  },
  profile: {
    label: 'Etapas da ativação',
    code: 'Confirmar o código',
    className: '',
  },
};

/** As três etapas de ativar a verificação, com a atual marcada. */
export function SetupSteps({
  current,
  variant = 'entry',
}: {
  current: SetupStep;
  variant?: keyof typeof VARIANTS;
}) {
  const at = STEPS.indexOf(current);
  const { label, code, className } = VARIANTS[variant];
  const names = { qr: 'Ler o QR code', code, codes: 'Guardar os códigos' };
  return (
    <ol aria-label={label} className={cn('flex flex-wrap gap-1.5', className)}>
      {STEPS.map((id, index) => (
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
          {names[id]}
          {index < at && <span className="sr-only">, feita</span>}
        </li>
      ))}
    </ol>
  );
}

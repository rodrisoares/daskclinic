import { StepList } from '@/components/ui/step-list';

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
  const { label, code, className } = VARIANTS[variant];
  return (
    <StepList
      label={label}
      steps={['Ler o QR code', code, 'Guardar os códigos']}
      current={STEPS.indexOf(current)}
      className={className}
    />
  );
}

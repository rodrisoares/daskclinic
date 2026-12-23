import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SiteHeading, SiteSection } from './site-parts';

const ITEMS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'database',
    title: 'Cada clínica só vê os próprios dados',
    text: 'A separação é feita no próprio banco de dados, e testes automáticos tentam ler os dados de outra clínica: precisam falhar.',
  },
  {
    icon: 'phone',
    title: 'Verificação em duas etapas',
    text: '2FA por aplicativo autenticador, com 10 códigos de recuperação. Você vê e encerra as suas sessões quando quiser.',
  },
  {
    icon: 'image',
    title: 'Fotos protegidas',
    text: 'As fotos das pacientes nunca ficam públicas: só abrem com login e permissão. As tiradas no celular pelo sistema não vão para a galeria.',
  },
  {
    icon: 'eye',
    title: 'Cada pessoa vê só o necessário',
    text: 'A recepção nunca vê a ficha, e cada profissional vê só a das próprias pacientes. O acesso às fichas fica na auditoria.',
  },
  {
    icon: 'download',
    title: 'Exportação e exclusão dos dados',
    text: 'Quem é dono(a) exporta os dados de uma paciente num arquivo e atende o pedido de exclusão com a anonimização. Quem é titular exporta os dados da clínica toda.',
  },
  {
    icon: 'shield',
    title: 'LGPD de ponta a ponta',
    text: 'A clínica é a controladora dos dados das pacientes, e a DaskClinic, a operadora. Se cancelar, você tem 90 dias para exportar tudo; depois, os dados são eliminados, fora o que a lei obriga a guardar.',
  },
];

export function SecuritySection() {
  return (
    <SiteSection id="seguranca" titleId="h-seg" tone="white">
      <div className="flex flex-col gap-7 lg:gap-[52px]">
        <SiteHeading
          id="h-seg"
          title="Segurança e LGPD, como dado de saúde pede."
        >
          A ficha das pacientes tem dados sensíveis. Por isso, cada pessoa da
          equipe vê só o que precisa para o trabalho dela.
        </SiteHeading>
        <ul className="grid gap-[26px] md:grid-cols-2 md:gap-x-10 lg:grid-cols-3 lg:gap-y-11">
          {ITEMS.map(({ icon, title, text }) => (
            <li key={title} className="flex flex-col gap-2.5">
              <span className="flex size-[46px] items-center justify-center rounded-xl bg-site-sky text-site-link">
                <Icon name={icon} size={22} />
              </span>
              <h3 className="font-heading text-[19px] leading-[1.3] font-semibold text-site-navy">
                {title}
              </h3>
              <p className="text-[16px] leading-[1.6] text-site-text">{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </SiteSection>
  );
}

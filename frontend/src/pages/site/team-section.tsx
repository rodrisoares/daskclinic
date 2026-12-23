import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { cn } from '@/lib/utils';
import { CheckItem, SiteHeading, SiteSection } from './site-parts';
import { TeamSimulator } from './team-simulator';

interface Role {
  name: string;
  icon: IconName;
  iconBox: string;
  check: string;
  seat: string;
  seatColors: string;
  text: string;
  points: string[];
}

const ROLES: Role[] = [
  {
    name: 'Dono(a)',
    icon: 'crown',
    iconBox: 'bg-site-sky text-site-link',
    check: 'text-site-link',
    seat: 'Ocupa vaga só se atender',
    seatColors: 'border-[#fedf89] bg-[#fffaeb] text-[#7a2e0e]',
    text: 'Cuida de tudo na clínica. Pode atender ou não: com “Eu também atendo”, ganha agenda e passa a ocupar uma vaga.',
    points: [
      'Agenda de toda a equipe, pacientes, ficha e fotos',
      'Financeiro, comissões e todos os relatórios',
      'Configurações, equipe e o plano da clínica',
      'Mais de uma pessoa pode ter este perfil, e uma delas é titular da assinatura',
    ],
  },
  {
    name: 'Recepção',
    icon: 'headphones',
    iconBox: 'bg-[#ecfdf3] text-[#067647]',
    check: 'text-[#067647]',
    seat: 'Não ocupa vaga e não tem limite',
    seatColors: 'border-[#a6e4b8] bg-[#ecfdf3] text-[#14532d]',
    text: 'Cuida da operação do dia: a agenda de toda a equipe, as pacientes, o caixa e os recebimentos.',
    points: [
      'Agenda de toda a equipe, com encaixes e confirmações',
      'Cadastro das pacientes, sem acesso à ficha',
      'Cobranças, caixa do dia e venda de pacotes',
      'Desconto até o limite definido por quem é dono(a)',
    ],
  },
  {
    name: 'Profissional',
    icon: 'clipboardPulse',
    iconBox: 'bg-[#ede9fe] text-[#5b21b6]',
    check: 'text-[#5b21b6]',
    seat: 'Ocupa 1 vaga',
    seatColors: 'border-[#bbdefb] bg-site-sky text-[#0d47a1]',
    text: 'Atende e registra: a própria agenda, as fichas das pacientes que atende e os números dos próprios atendimentos.',
    points: [
      'A própria agenda e quem já chegou',
      'Ficha, evolução e fotos das próprias pacientes',
      'Orçamentos a partir da avaliação',
      'Os próprios números e comissões',
    ],
  },
];

function RoleCard({ role }: { role: Role }) {
  return (
    <article className="flex flex-col gap-3.5 rounded-[16px] border border-surface-border bg-surface px-5 pt-[22px] pb-6 lg:gap-4 lg:px-7 lg:pt-7 lg:pb-[30px]">
      <div className="flex items-center gap-3 lg:gap-3.5">
        <span
          className={cn(
            'flex size-11 items-center justify-center rounded-xl lg:size-12 lg:rounded-2xl',
            role.iconBox,
          )}
        >
          <Icon name={role.icon} size={23} />
        </span>
        <h4 className="font-heading text-[22px] font-semibold lg:text-[24px]">
          {role.name}
        </h4>
      </div>
      <span
        className={cn(
          'inline-flex min-h-7 items-center self-start rounded-full border px-3 py-[3px] text-[13.5px] font-semibold',
          role.seatColors,
        )}
      >
        {role.seat}
      </span>
      <p className="text-[15.5px] leading-[1.6] text-label lg:text-[16px]">
        {role.text}
      </p>
      <ul className="flex flex-col gap-2.5 border-t border-surface-border pt-4 text-[14.5px] text-label">
        {role.points.map((point) => (
          <CheckItem key={point} iconClassName={role.check}>
            {point}
          </CheckItem>
        ))}
      </ul>
    </article>
  );
}

/** Os perfis de usuário e o simulador da equipe, com o preço. */
export function TeamSection() {
  return (
    <SiteSection titleId="h-equipe" tone="gray">
      <div className="flex flex-col gap-[22px] lg:gap-9">
        <SiteHeading
          id="h-equipe"
          title="Monte sua equipe e veja o preço na hora."
        >
          Você paga por vaga, e só ocupa vaga quem tem agenda. Conte quem
          trabalha na sua clínica: as vagas e o preço nos três ciclos aparecem
          na hora.
        </SiteHeading>
        <div id="perfis" className="flex scroll-mt-3 flex-col gap-3 lg:gap-4">
          <h3 className="font-heading text-[18px] font-semibold lg:text-[20px]">
            Os três perfis de usuário
          </h3>
          <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
            {ROLES.map((role) => (
              <RoleCard key={role.name} role={role} />
            ))}
          </div>
        </div>
        <TeamSimulator />
      </div>
    </SiteSection>
  );
}

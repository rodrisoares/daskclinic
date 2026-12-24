import { useId } from 'react';
import { Link } from 'react-router';
import { buttonStyles } from '@/components/ui/button-styles';
import { supportPath } from '@/lib/platform/paths';
import { Button } from '@/components/ui/button';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { seatsText } from '@/lib/plan/plan-prices';

export type ClinicActionId = 'seats' | 'trial' | 'block' | 'unblock';

interface ActionItem {
  title: string;
  text: string;
  button: string;
  variant?: 'primary' | 'secondary' | 'danger';
  /** Sem ela e sem o endereço, a ação ainda não existe. */
  action?: ClinicActionId;
  to?: (clinicId: string) => string;
  disabled?: boolean;
}

const SUPPORT: ActionItem = {
  title: 'Entrar pelo acesso de suporte',
  text: 'Você escolhe como quem ver. Começa só para leitura, por 15 min. Os donos e a pessoa vista são avisados.',
  button: 'Entrar como um usuário',
  to: supportPath,
};

/** Por que o teste não pode ser estendido agora. */
function trialText({ can, holder, situation }: ClinicDetail): string {
  const rule =
    'Só para clínicas em teste ou que caíram em somente leitura sem pagar.';
  if (can.extendTrial) return rule;
  if (!holder) return 'O teste começa quando o convite for aceito.';
  if (situation === 'BLOCKED') {
    return `${rule} Com a clínica bloqueada, desbloqueie antes.`;
  }
  return `${rule} Não é o caso desta.`;
}

function actionsOf(clinic: ClinicDetail): ActionItem[] {
  const { can, holder, usedSeats, seats, situation } = clinic;
  return [
    SUPPORT,
    {
      title: 'Mudar vagas',
      text: can.changeSeats
        ? `Hoje, ${usedSeats} de ${seatsText(seats)} em uso. Pede motivo${holder ? ', e quem é titular recebe um aviso no sino e por e-mail' : ''}.`
        : 'As vagas não mudam numa clínica cancelada.',
      button: 'Mudar vagas',
      action: 'seats',
      disabled: !can.changeSeats,
    },
    {
      title: 'Dar espaço extra para fotos',
      text: 'Pede motivo e fica na auditoria da plataforma.',
      button: 'Dar espaço extra',
    },
    {
      title: 'Dar desconto',
      text: 'Em % ou em R$, com prazo opcional. Aparece na fatura e no Meu plano.',
      button: 'Dar desconto',
    },
    {
      title: 'Estender o teste',
      text: trialText(clinic),
      button: 'Estender o teste',
      action: 'trial',
      disabled: !can.extendTrial,
    },
    situation === 'BLOCKED'
      ? {
          title: 'Desbloquear',
          text: 'A clínica volta à situação de antes, a equipe volta a entrar e o link público volta ao ar.',
          button: 'Desbloquear',
          variant: 'primary',
          action: 'unblock',
          disabled: !can.unblock,
        }
      : {
          title: 'Bloquear a clínica',
          text: 'Só para fraude, abuso ou ordem judicial. Ninguém da equipe entra e o link público sai do ar.',
          button: 'Bloquear',
          variant: 'danger',
          action: 'block',
          disabled: !can.block,
        },
    {
      title: 'Cancelar a assinatura',
      text: 'No fim do mês ou agora. Depois, 90 dias em somente leitura para exportar.',
      button: 'Cancelar a assinatura',
    },
  ];
}

/** O painel das ações, ao lado das abas. O atendente só tem a do suporte. */
export function ClinicActions({
  clinic,
  isSuperAdmin,
  onAction,
}: {
  clinic: ClinicDetail;
  isSuperAdmin: boolean;
  onAction: (action: ClinicActionId) => void;
}) {
  const id = useId();
  const items = isSuperAdmin ? actionsOf(clinic) : [SUPPORT];
  return (
    <aside
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-1 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
    >
      <h2
        id={id}
        className="font-heading text-[17px] leading-[1.3] font-semibold"
      >
        Ações
      </h2>
      <p className="text-[13px] leading-[1.45] text-subtle">
        {isSuperAdmin
          ? 'Cada uma diz o que muda antes de confirmar.'
          : 'O que o atendente pode fazer aqui.'}
      </p>
      <ul className="flex flex-col">
        {items.map((item) => {
          const { title, text, button, variant, action, to, disabled } = item;
          return (
            <li
              key={title}
              className="flex flex-col items-start gap-2 border-b border-overlay-divider py-3 last:border-b-0 last:pb-0"
            >
              <span className="flex flex-col gap-0.5">
                <strong className="text-sm font-semibold">{title}</strong>
                <span className="text-[13px] leading-[1.45] text-subtle">
                  {text}
                  {!action && !to && ' Em breve.'}
                </span>
              </span>
              {to ? (
                <Link
                  to={to(clinic.id)}
                  className={buttonStyles({
                    variant: 'secondary',
                    size: 'sm',
                    className: 'max-md:h-11 max-md:w-full',
                  })}
                >
                  {button}
                </Link>
              ) : (
                <Button
                  variant={action ? (variant ?? 'secondary') : 'secondary'}
                  size="sm"
                  className="max-md:h-11 max-md:w-full"
                  disabled={!action || disabled}
                  onClick={() => action && onAction(action)}
                >
                  {button}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {!isSuperAdmin && (
        <p className="mt-3 border-t border-overlay-divider pt-3 text-[13px] leading-[1.45] text-subtle">
          Vagas, valores, faturas, desconto, bloqueio, teste e cancelamento
          ficam com o super admin.
        </p>
      )}
    </aside>
  );
}

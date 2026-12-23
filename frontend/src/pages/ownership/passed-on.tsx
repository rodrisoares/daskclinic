import { Link } from 'react-router';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { useNow } from '@/hooks/use-now';
import { PLAN_PATH } from '@/lib/navigation/profile-menus';
import type { OwnershipView } from '@/lib/ownership/ownership-api';
import { firstNameOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { dateText } from '@/lib/team/people';
import { StageCard } from './ownership-parts';

/** Para quem passou a titularidade: o que mudou e como voltar. */
export function PassedOn({
  passedTo: { name, at },
  timeZone,
}: {
  passedTo: NonNullable<OwnershipView['passedTo']>;
  timeZone: string;
}) {
  const { session } = useSession();
  const today = dateText(new Date(useNow()).toISOString(), timeZone);
  const day = dateText(at, timeZone);
  const first = firstNameOf(name);
  const attends = session?.clinics.find(
    ({ id }) => id === session.activeClinicId,
  )?.alsoAttends;
  const link = buttonStyles({ variant: 'secondary' });

  return (
    <StageCard
      title={`Pronto: ${first} é titular`}
      tag={
        <StatusTag tone="success">
          Aceito {day === today ? 'hoje' : `em ${day}`}
        </StatusTag>
      }
      tone="done"
    >
      <p className="text-sm leading-normal wrap-anywhere">
        Você continua como dono(a), com acesso a tudo
        {attends && ' e com a sua agenda'}. O que passou para {first}: o plano
        (ciclo, dados de cobrança e cancelamento), mexer em outros donos e
        transferir a titularidade de novo.
      </p>
      <div className="flex flex-wrap gap-2.5">
        <Link to={PLAN_PATH} className={link}>
          Ver Meu plano
        </Link>
        <Link to="/app/administracao/usuarios" className={link}>
          Ver Usuários
        </Link>
      </div>
      <Notice>
        Para voltar a ser titular, {first} faz o mesmo caminho: escolhe você, e
        você aceita.
      </Notice>
    </StageCard>
  );
}

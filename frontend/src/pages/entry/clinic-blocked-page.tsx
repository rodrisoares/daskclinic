import { Link, Navigate } from 'react-router';
import { EntryPage } from '@/components/entry/entry-page';
import { Icon } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { useSignOut } from '@/hooks/use-sign-out';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { activeClinicOf, roleOf, theClinic } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { shortDay } from '@/lib/team/people';

/** A clínica foi bloqueada pela DaskClinic: ninguém da equipe entra nela. */
export function ClinicBlockedPage() {
  const { session, destination } = useSession();
  const { signOut, leaving } = useSignOut();
  const clinic = activeClinicOf(session);
  if (session?.pending !== 'CLINIC_BLOCKED' || !clinic || !session.blocked) {
    return <Navigate to={destination} replace />;
  }
  const { since, holderName } = session.blocked;
  const button = 'max-md:h-12 max-md:flex-1';
  return (
    <EntryPage title="Clínica bloqueada" width="blocked">
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-tag-danger-bg text-error-text">
          <Icon name="lock" size={26} strokeWidth={2} />
        </span>
        <p className="mt-1.5 text-[13px] wrap-anywhere text-subtle">
          {session.user.name} · {roleOf(clinic)}
        </p>
        <h1 className="font-heading text-2xl leading-[1.3] font-semibold wrap-anywhere">
          {theClinic(clinic.name)} está bloqueada
        </h1>
        <p className="text-[15px] leading-[1.55] wrap-anywhere text-subtle">
          Desde {shortDay(since, clinic.timezone)}, ninguém da equipe consegue
          entrar nesta clínica. A DaskClinic enviou o motivo por e-mail para{' '}
          {clinic.isHolder
            ? 'você, que é titular'
            : `quem é titular${holderName ? `, ${holderName}` : ''}`}
          .
        </p>
      </div>
      <Notice tone="success" className="rounded-xl px-4 py-3.5 text-sm">
        <strong className="font-semibold">Os dados estão guardados.</strong>{' '}
        Pacientes, agenda, prontuários e financeiro continuam no sistema e
        voltam como estavam quando a clínica for liberada.
      </Notice>
      <section className="flex flex-col items-start gap-2">
        <h2 className="font-heading text-base font-semibold">
          Fale com o suporte
        </h2>
        <p className="text-sm leading-normal text-label">
          Abra um chamado para entender o bloqueio e o que fazer para liberar. O
          suporte responde em até 1 dia útil, aqui e no seu e-mail.
        </p>
        <SoonLink
          className={buttonStyles({
            className:
              'mt-1 text-brand-foreground no-underline max-md:h-12 max-md:w-full',
          })}
        >
          <Icon name="plus" strokeWidth={2} />
          Abrir chamado
        </SoonLink>
      </section>
      <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-3 border-t border-surface-border pt-4">
        {session.clinics.length > 1 && (
          <>
            <p className="min-w-0 flex-1 basis-44 text-sm text-subtle">
              Tem acesso a outra clínica?
            </p>
            <Link
              to={ENTRY.chooseClinic}
              className={buttonStyles({
                variant: 'secondary',
                className: button,
              })}
            >
              <Icon name="swap" strokeWidth={2} />
              Trocar de clínica
            </Link>
          </>
        )}
        <Button
          variant="secondary"
          className={`text-error-text ${button}`}
          loading={leaving}
          onClick={signOut}
        >
          Sair
        </Button>
      </div>
    </EntryPage>
  );
}

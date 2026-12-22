import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { CrashState } from '@/components/ui/screen-state';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { usePerson } from '@/lib/session/session';
import { useCrashReport } from './use-crash-report';

/** No lugar da tela que quebrou, com o menu e o topo funcionando. */
export function ScreenCrash({ error }: { error: unknown }) {
  const crash = useCrashReport(error, 'screen');
  const person = usePerson();
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <div className="rounded-xl border border-surface-border bg-surface">
      <CrashState {...crash}>
        <Button
          // Ir para o mesmo endereço monta a tela de novo.
          onClick={() =>
            void navigate(location, {
              replace: true,
              state: location.state as unknown,
            })
          }
        >
          Tentar de novo
        </Button>
        <Link
          to={PROFILE_MENUS[person.profile].home}
          className={buttonStyles({ variant: 'secondary' })}
        >
          Ir para o início
        </Link>
      </CrashState>
    </div>
  );
}

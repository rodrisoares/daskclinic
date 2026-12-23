import { Link, Navigate, useLocation } from 'react-router';
import { CodeStep } from '@/components/entry/code-step';
import { EntryPage } from '@/components/entry/entry-page';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';

/** A segunda etapa do login, depois da senha certa. */
export function CodePage() {
  const { status, destination, signedIn } = useSession();
  const location = useLocation();
  const { ticket, email } = (location.state ?? {}) as {
    ticket?: string;
    email?: string;
  };

  if (status === 'in') return <Navigate to={destination} replace />;
  if (!ticket) return <Navigate to={ENTRY.login} replace />;

  return (
    <EntryPage title="Verificação em duas etapas">
      <CodeStep
        onCode={async (code) => {
          const answer = await authApi.loginCode(ticket, code);
          if (answer.status === 'SIGNED_IN') signedIn(answer.session);
        }}
        back={
          <Link
            to={ENTRY.login}
            replace
            state={{ email }}
            className="text-sm text-link underline hover:no-underline"
          >
            Voltar para a senha
          </Link>
        }
      />
    </EntryPage>
  );
}

import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { Icon } from '@/components/icon';
import { UserAvatar } from '@/components/user-avatar';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { useSession } from '@/lib/session/session';

/**
 * A página provisória da raiz, até existir o login. Em desenvolvimento, ela
 * lista as pessoas fictícias, uma por papel, e leva à página de componentes.
 */
export function EntryPage() {
  const { person, demoPeople, enterAs } = useSession();

  useEffect(() => {
    document.title = 'DaskClinic';
  }, []);

  if (person)
    return <Navigate to={PROFILE_MENUS[person.profile].home} replace />;

  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-2 p-6 text-center">
      <h1 className="font-heading text-3xl font-semibold">DaskClinic</h1>
      <p className="text-muted-foreground">Sistema em construção.</p>
      {demoPeople.length > 0 && (
        <section
          aria-labelledby="ver-como"
          className="mt-6 w-full max-w-sm rounded-xl border border-surface-border bg-surface p-2 text-left"
        >
          <h2
            id="ver-como"
            className="px-2.5 pt-2 pb-1.5 text-xs text-muted-foreground"
          >
            Ver o sistema como (só em desenvolvimento)
          </h2>
          <ul>
            {demoPeople.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => enterAs(item.id)}
                  className="flex w-full items-center gap-3 rounded-md p-2.5 text-left -outline-offset-2 hover:bg-nav-hover"
                >
                  <UserAvatar initials={item.initials} color={item.color} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium">{item.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {item.role}
                    </span>
                  </span>
                  <Icon name="chevronRight" size={16} />
                </button>
              </li>
            ))}
          </ul>
          <Link
            to="/dev/componentes"
            className="mt-1 flex min-h-11 items-center gap-3 rounded-md border-t border-surface-border px-2.5 text-sm font-medium text-link -outline-offset-2 hover:underline"
          >
            Ver os componentes
          </Link>
        </section>
      )}
    </main>
  );
}

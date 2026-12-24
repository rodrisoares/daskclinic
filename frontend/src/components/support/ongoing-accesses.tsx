import { Link } from 'react-router';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { supportPath } from '@/lib/platform/paths';
import { useOngoingAccesses } from '@/lib/support/use-support';

/**
 * "Agora na plataforma": o que está acontecendo e não pode passar despercebido
 * ao super admin. Some quando não há nada.
 */
export function OngoingAccesses() {
  const isSuperAdmin = useIsSuperAdmin();
  const { data } = useOngoingAccesses(isSuperAdmin);
  if (!isSuperAdmin || !data?.length) return null;
  const count = data.length;
  return (
    <div
      role="region"
      aria-label="Agora na plataforma"
      className="flex flex-none flex-wrap items-center gap-x-2.5 gap-y-2 border-b border-surface-border bg-surface px-3.5 py-2 md:px-6"
    >
      <span className="text-xs font-semibold tracking-[.04em] text-subtle uppercase">
        Agora na plataforma
      </span>
      <Link
        to={supportPath(data[0].clinicId)}
        className="inline-flex h-[30px] items-center gap-2 rounded-full border border-support-soft-border bg-notice-lilas-bg px-3 text-[13px] font-medium whitespace-nowrap text-notice-lilas-text no-underline hover:underline max-md:h-11"
      >
        <span
          aria-hidden="true"
          className="size-2 flex-none rounded-full bg-support-dot"
        />
        {count === 1
          ? '1 acesso de suporte em andamento'
          : `${count} acessos de suporte em andamento`}
      </Link>
    </div>
  );
}

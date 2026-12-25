import { Icon } from '@/components/icon';
import { UserAvatar } from '@/components/user-avatar';
import { useSignOut } from '@/hooks/use-sign-out';
import type { Person } from '@/lib/session/session';

/** Quem está entrando, com a saída, em cima do cartão. */
export function EntryPerson({
  person,
  line = person.entryLine,
}: {
  person: Person;
  /** Outro texto no lugar do nome com o papel. */
  line?: string;
}) {
  const { signOut } = useSignOut();
  return (
    <div className="-mt-2 mb-4 flex max-w-full items-center gap-2.5 rounded-full border border-surface-border bg-surface py-1.5 pr-2 pl-1.5 text-[13px] text-label">
      <UserAvatar
        initials={person.initials}
        color={person.color}
        photo={person.photo}
        className="size-7 text-[11px]"
      />
      <span className="min-w-0">{line}</span>
      <button
        type="button"
        onClick={signOut}
        className="inline-flex flex-none items-center gap-1 rounded-full px-2 py-1 font-medium text-link hover:underline"
      >
        <Icon name="logout" size={15} strokeWidth={2} />
        Sair
      </button>
    </div>
  );
}

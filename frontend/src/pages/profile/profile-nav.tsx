import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { StatusTag } from '@/components/ui/status-tag';
import type {
  ProfileSection,
  ProfileSectionGroup,
} from '@/lib/navigation/profile-sections';
import { cn } from '@/lib/utils';

/** O que vai no endereço ao abrir uma seção pela lista do celular. */
export interface ProfileLinkState {
  fromList?: boolean;
}

interface ProfileNavProps {
  root: string;
  groups: ProfileSectionGroup[];
  current?: ProfileSection;
  twoFactorEnabled: boolean;
  /** A clínica mudou um protocolo em que a pessoa tem versão própria. */
  outdatedProtocol: boolean;
  /** No celular, a lista é a tela toda, e cada item abre outra. */
  mobile?: boolean;
}

/** As seções do "Meu perfil", com a atual marcada. */
export function ProfileNav({
  root,
  groups,
  current,
  twoFactorEnabled,
  outdatedProtocol,
  mobile = false,
}: ProfileNavProps) {
  const state: ProfileLinkState = { fromList: mobile };

  const tagOf = ({ id, soon }: ProfileSection) => {
    if (soon) return <StatusTag className="px-2 py-0.5">Em breve</StatusTag>;
    if (id === 'protocolos' && outdatedProtocol) {
      return (
        <StatusTag tone="warning" className="px-2 py-0.5 font-semibold">
          Conferir
        </StatusTag>
      );
    }
    if (id !== 'verificacao') return null;
    return (
      <StatusTag
        tone={twoFactorEnabled ? 'success' : 'warning'}
        className="px-2 py-0.5 font-semibold"
      >
        {twoFactorEnabled ? 'Ligada' : 'Desligada'}
      </StatusTag>
    );
  };

  return (
    <nav
      aria-label="Seções do perfil"
      className="grid gap-3 rounded-2xl border border-surface-border bg-surface px-2.5 py-3 md:grid-cols-2 @min-[730px]:w-[272px] @min-[730px]:flex-none @min-[730px]:grid-cols-1"
    >
      {groups.map(({ label, sections }) => (
        <div key={label} className="flex min-w-0 flex-col gap-0.5">
          <h2 className="px-2.5 py-1 text-xs font-semibold tracking-[.04em] text-muted-foreground uppercase">
            {label}
          </h2>
          <ul className="flex flex-col gap-0.5">
            {sections.map((section) => {
              const active = section.id === current?.id;
              return (
                <li key={section.id}>
                  <Link
                    to={`${root}/${section.id}`}
                    state={state}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-2.5 text-sm no-underline',
                      mobile ? 'min-h-12 py-2 text-[15px]' : 'min-h-9 py-2',
                      active
                        ? 'bg-surface-active font-medium text-nav-active-text'
                        : 'text-nav-text hover:bg-nav-hover',
                    )}
                  >
                    <Icon name={section.icon} />
                    <span className="min-w-0 flex-1 leading-tight">
                      {section.label}
                    </span>
                    {tagOf(section)}
                    {mobile && (
                      <Icon
                        name="chevronRight"
                        size={16}
                        className="text-subtle"
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

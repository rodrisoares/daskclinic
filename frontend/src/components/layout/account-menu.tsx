import { Popover } from '@base-ui/react/popover';
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { UnreadCount } from '@/components/notifications/unread-count';
import { UserAvatar } from '@/components/user-avatar';
import { usePanelOpen } from '@/hooks/use-panel-open';
import { useSignOut } from '@/hooks/use-sign-out';
import type { ProfileMenu } from '@/lib/navigation/menu';
import { useBell } from '@/lib/notifications/use-bell';
import { useSession } from '@/lib/session/session';
import { useSupportControls } from '@/lib/support/support-controls';
import type { Person } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { FloatingPanel } from './floating-panel';
import { useClinicSwitch } from './use-clinic-switch';

interface SectionProps {
  label: string;
  /** Uma linha menor embaixo do nome. */
  detail?: string;
  className: string;
  children: ReactNode;
}

/** Um item que abre outros ali mesmo, sem sair da lista. */
function Section({ label, detail, className, children }: SectionProps) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={className}
      >
        <span className="flex min-w-0 flex-1 flex-col">
          {label}
          {detail && (
            <span className="truncate text-xs text-muted-foreground">
              {detail}
            </span>
          )}
        </span>
        <Icon
          name="chevronDown"
          size={16}
          className={cn(open && 'rotate-180')}
        />
      </button>
      <ul
        id={listId}
        hidden={!open}
        aria-label={label}
        className={cn('mb-1 flex-col', open && 'flex')}
      >
        {children}
      </ul>
    </li>
  );
}

interface AccountMenuProps {
  menu: ProfileMenu;
  person: Person;
  /**
   * No celular, os itens são maiores, para o dedo, e a troca de clínica fica
   * aqui: o seletor é só da barra do topo do computador.
   */
  mobile?: boolean;
}

/** A lista do avatar: Meu perfil, Preferências de avisos, Ajuda e Sair. */
export function AccountMenu({ menu, person, mobile }: AccountMenuProps) {
  const { clinic } = useSession();
  const { signOut } = useSignOut();
  const support = useSupportControls();
  const switchClinic = useClinicSwitch(menu.home);
  const [open, setOpen] = usePanelOpen();
  const unread = useBell().data?.unreadByClinic ?? {};

  const item = cn(
    'flex w-full items-center gap-2 text-left no-underline -outline-offset-2 hover:bg-nav-hover',
    mobile ? 'min-h-11 rounded-lg px-3' : 'rounded-md px-2.5 py-[9px]',
  );
  const subItem = cn(
    item,
    mobile ? 'min-h-10 gap-2.5 pl-6 text-sm' : 'py-2 pl-[22px] text-[13px]',
  );

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        aria-label={`Sua conta, ${person.name}`}
        className={cn(
          'flex flex-none items-center justify-center rounded-full',
          mobile && '-m-1 size-10',
        )}
      >
        <UserAvatar
          initials={person.initials}
          color={person.color}
          photo={person.photo}
          className={mobile ? undefined : 'size-9 text-[13px]'}
        />
      </Popover.Trigger>
      <FloatingPanel
        label="Sua conta"
        side="bottom"
        align="end"
        sideOffset={mobile ? 8 : 10}
        alignOffset={mobile ? 4 : 0}
        className={mobile ? 'w-[260px] rounded-2xl text-[15px]' : 'w-[250px]'}
      >
        <p className="mb-1 flex flex-col gap-0.5 border-b border-overlay-divider px-2.5 py-2">
          <span className="font-medium">{person.name}</span>
          <span className="text-xs text-muted-foreground">
            {person.accountLine}
          </span>
        </p>
        <ul className="flex flex-col">
          {mobile && clinic && person.clinics.length > 1 && (
            <Section
              label="Trocar de clínica"
              detail={clinic.name}
              className={cn(item, 'py-1.5')}
            >
              {person.clinics.map((option) => {
                const selected = option.id === clinic.id;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => {
                        setOpen(false);
                        switchClinic(option.id);
                      }}
                      className={cn(
                        subItem,
                        selected && 'font-medium text-nav-active-text',
                      )}
                    >
                      <span className="min-w-0 flex-1">{option.name}</span>
                      <UnreadCount count={unread[option.id] ?? 0} />
                      {selected && (
                        <Icon name="check" size={16} strokeWidth={2} />
                      )}
                    </button>
                  </li>
                );
              })}
            </Section>
          )}
          <li>
            <Link to={menu.profile} className={item}>
              Meu perfil
            </Link>
          </li>
          <li>
            <Link to={menu.notificationSettings} className={item}>
              Preferências de avisos
            </Link>
          </li>
          {menu.help.length > 0 && (
            <Section label="Ajuda e suporte" className={item}>
              {menu.help.map((link) => (
                <li key={link.to}>
                  <Link to={link.to} className={subItem}>
                    {mobile && <Icon name={link.icon} />}
                    {link.label}
                  </Link>
                </li>
              ))}
            </Section>
          )}
          <li>
            <button
              type="button"
              onClick={() => {
                if (!support) signOut();
                else {
                  // Quem está aqui é o suporte: sair é terminar o acesso.
                  setOpen(false);
                  support.askToEnd();
                }
              }}
              className={cn(item, 'text-error-text')}
            >
              Sair
            </button>
          </li>
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}

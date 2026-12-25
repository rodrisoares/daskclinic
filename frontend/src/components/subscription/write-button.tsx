import type { ComponentProps } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useNotify } from '@/hooks/use-notify';
import { CLOSED_TEXT } from '@/lib/support/support-texts';
import { useReadOnly } from '@/lib/subscription/read-only';
import { cn } from '@/lib/utils';

interface SupportLock {
  /** Fechado no acesso de suporte, mesmo com as alterações liberadas. */
  closedInSupport?: boolean;
  /** O que o clique diz, então. */
  closedText?: string;
}

/** Por que o botão está travado agora, se estiver. */
function useLock({ closedInSupport, closedText = CLOSED_TEXT }: SupportLock) {
  const notify = useNotify();
  const { isReadOnly, isSupport, reason, explain } = useReadOnly();
  if (closedInSupport && isSupport) {
    return { reason: closedText, explain: () => notify.info(closedText) };
  }
  return isReadOnly ? { reason, explain } : null;
}

type LockableProps = ComponentProps<typeof Button> & { icon?: IconName };

function LockableButton({
  lock,
  icon,
  children,
  ...props
}: LockableProps & { lock: ReturnType<typeof useLock> }) {
  if (!lock || props.disabled) {
    return (
      <Button {...props}>
        {icon && <Icon name={icon} strokeWidth={2} />}
        {children}
      </Button>
    );
  }
  const { id, size, variant, className } = props;
  return (
    <Button
      id={id}
      variant="locked"
      size={size}
      aria-disabled
      title={lock.reason}
      onClick={lock.explain}
      className={cn(
        className,
        'text-subtle',
        variant === 'link' && 'border-0 bg-transparent px-1 hover:underline',
      )}
    >
      <Icon name="lock" size={size === 'sm' ? 14 : 18} strokeWidth={2} />
      {children}
    </Button>
  );
}

/**
 * O botão que cria ou altera algo. Com a clínica em somente leitura, ganha um
 * cadeado, e o clique explica o motivo. Um botão já desligado continua assim.
 */
export function WriteButton({
  closedInSupport,
  closedText,
  ...props
}: LockableProps & SupportLock) {
  const lock = useLock({ closedInSupport, closedText });
  return <LockableButton lock={lock} {...props} />;
}

/**
 * O que funciona até em somente leitura, mas fica sempre fechado no acesso de
 * suporte.
 */
export function OpenButton(props: LockableProps) {
  const lock = useLock({ closedInSupport: true });
  const { isSupport } = useReadOnly();
  return <LockableButton lock={isSupport ? lock : null} {...props} />;
}

/** A chave que altera algo, com a mesma trava. */
export function WriteSwitch({
  onClick,
  className,
  closedInSupport,
  closedText,
  ...props
}: ComponentProps<typeof Switch> & SupportLock) {
  const lock = useLock({ closedInSupport, closedText });
  return (
    <Switch
      {...props}
      {...(lock && { 'aria-disabled': true, title: lock.reason })}
      onClick={lock ? lock.explain : onClick}
      className={cn(className, lock && 'opacity-(--button-disabled-opacity)')}
    />
  );
}

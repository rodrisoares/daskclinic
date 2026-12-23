import type { ComponentProps } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useReadOnly } from '@/lib/subscription/read-only';
import { cn } from '@/lib/utils';

const LOCK_REASON = 'Bloqueado: a clínica está em somente leitura.';

/**
 * O botão que cria ou altera algo. Com a clínica em somente leitura, ganha um
 * cadeado, e o clique explica o motivo. Um botão já desligado continua assim.
 */
export function WriteButton({
  icon,
  children,
  ...props
}: ComponentProps<typeof Button> & { icon?: IconName }) {
  const { isReadOnly, explain } = useReadOnly();
  if (!isReadOnly || props.disabled) {
    return (
      <Button {...props}>
        {icon && <Icon name={icon} strokeWidth={2} />}
        {children}
      </Button>
    );
  }
  const { size, variant, className } = props;
  return (
    <Button
      variant="locked"
      size={size}
      aria-disabled
      title={LOCK_REASON}
      onClick={explain}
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

/** A chave que altera algo, com a mesma trava. */
export function WriteSwitch({
  onClick,
  className,
  ...props
}: ComponentProps<typeof Switch>) {
  const { isReadOnly, explain } = useReadOnly();
  return (
    <Switch
      {...props}
      {...(isReadOnly && { 'aria-disabled': true, title: LOCK_REASON })}
      onClick={isReadOnly ? explain : onClick}
      className={cn(
        className,
        isReadOnly && 'opacity-(--button-disabled-opacity)',
      )}
    />
  );
}

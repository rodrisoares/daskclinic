import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { formatDateTime } from '@/lib/format/format';
import { cn } from '@/lib/utils';
import { Button } from './button';

interface StateProps {
  icon: IconName;
  iconClassName: string;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  role?: 'alert';
}

function ScreenState({
  icon,
  iconClassName,
  title,
  description,
  action,
  role,
}: StateProps) {
  return (
    <div
      role={role}
      className="flex flex-col items-center gap-3.5 px-5 py-8 text-center"
    >
      <span
        className={cn(
          'flex size-11 items-center justify-center rounded-full',
          iconClassName,
        )}
      >
        <Icon name={icon} size={22} strokeWidth={2} />
      </span>
      <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
        {title}
      </h2>
      {description && (
        <p className="max-w-md text-sm text-subtle">{description}</p>
      )}
      {action}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  /** O que fazer agora, como "Mude os filtros ou a busca". */
  description?: ReactNode;
  icon?: IconName;
  /** `info` quando o vazio não quer dizer "tudo em dia". */
  tone?: 'success' | 'info';
  action?: ReactNode;
}

/** Quando não há nada para mostrar. Vai dentro do cartão da lista. */
export function EmptyState({
  icon = 'check',
  tone = 'success',
  ...props
}: EmptyStateProps) {
  return (
    <ScreenState
      icon={icon}
      iconClassName={
        tone === 'info'
          ? 'bg-tag-info-bg text-tag-info-text'
          : 'bg-tag-success-bg text-tag-success-text'
      }
      {...props}
    />
  );
}

interface ErrorStateProps {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  /** A nova tentativa está em andamento. */
  retrying?: boolean;
}

/** Quando os dados não chegaram. */
export function ErrorState({
  title = 'Não foi possível carregar',
  description = 'Confira a sua conexão e tente de novo.',
  onRetry,
  retrying,
}: ErrorStateProps) {
  return (
    <ScreenState
      role="alert"
      icon="alert"
      iconClassName="bg-tag-danger-bg text-tag-danger-text"
      title={title}
      description={description}
      action={
        onRetry && (
          <Button
            variant="secondary"
            loading={retrying}
            loadingText="Tentando..."
            onClick={onRetry}
          >
            Tentar de novo
          </Button>
        )
      }
    />
  );
}

interface CrashStateProps {
  /** O código do erro no registro da API. `null` quando ele não foi mandado. */
  code: string | null;
  at: Date;
  /** Os botões. */
  children: ReactNode;
}

/** Quando a própria tela quebra. O código e o horário ajudam o suporte. */
export function CrashState({ code, at, children }: CrashStateProps) {
  return (
    <ScreenState
      role="alert"
      icon="alert"
      iconClassName="bg-tag-danger-bg text-tag-danger-text"
      title="Algo deu errado"
      description={
        code
          ? 'Esta tela teve um problema e não pôde continuar. Se acontecer de novo, passe o código abaixo ao suporte.'
          : 'Esta tela teve um problema e não pôde continuar. Se acontecer de novo, fale com o suporte.'
      }
      action={
        <>
          <div className="flex flex-wrap justify-center gap-2.5">
            {children}
          </div>
          <p className="text-[13px] text-muted-foreground">
            {code && (
              <>
                Código <span className="font-medium select-all">{code}</span>
                {' · '}
              </>
            )}
            {formatDateTime(at)}
          </p>
        </>
      }
    />
  );
}

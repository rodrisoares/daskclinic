import { useEffect } from 'react';
import { Link } from 'react-router';
import { EntryHeading } from '@/components/entry/entry-heading';
import { SoonLink } from '@/components/soon-link';
import { buttonStyles } from '@/components/ui/button-styles';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { formatTime } from '@/lib/format/format';
import { ENTRY } from '@/lib/navigation/entry-paths';

export interface Lock {
  email: string;
  /** Quando a entrada volta, em milissegundos. */
  until: number;
  supportCode: string;
}

/** "Entrada bloqueada por 30 minutos". No horário, o formulário volta sozinho. */
export function LoginLocked({
  lock,
  onUnlock,
}: {
  lock: Lock;
  onUnlock: () => void;
}) {
  const over = useSecondsLeft(lock.until) === 0;
  useEffect(() => {
    if (over) onUnlock();
  }, [over, onUnlock]);

  return (
    <>
      <EntryHeading
        icon="lock"
        tone="warning"
        title="Entrada bloqueada por 30 minutos"
        announce
      >
        Foram 5 tentativas erradas seguidas. Por segurança, a entrada fica
        bloqueada por 30 minutos e volta às{' '}
        <strong className="font-semibold text-foreground">
          {formatTime(new Date(lock.until))}
        </strong>
        .
      </EntryHeading>
      <div className="flex flex-col gap-2 rounded-xl border border-surface-border bg-surface-raised px-4 py-3.5 text-sm leading-normal text-label">
        <p>
          <strong className="font-semibold">Foi você?</strong> Crie uma senha
          nova agora: se houver uma conta com este e-mail, o link chega em
          instantes.
        </p>
        <p>
          <strong className="font-semibold">Não foi você?</strong> A sua senha
          continua a mesma. Se quiser, troque-a por precaução.
        </p>
      </div>
      <Link
        to={ENTRY.forgotPassword}
        state={{ email: lock.email }}
        className={buttonStyles({ size: 'xl' })}
      >
        Criar uma senha nova
      </Link>
      <p className="text-center text-[13px] text-muted-foreground">
        Precisa de ajuda? <SoonLink>Fale com o suporte</SoonLink>
        {lock.supportCode && (
          <>
            {' '}
            e informe o código{' '}
            <strong className="font-mono text-sm whitespace-nowrap text-foreground select-all">
              {lock.supportCode}
            </strong>
          </>
        )}
        .
      </p>
    </>
  );
}

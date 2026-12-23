import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { CodesLeaveGuard } from '@/components/two-factor/codes-leave-guard';
import { ConfirmIdentityDialog } from '@/components/two-factor/confirm-identity-dialog';
import { ReadQrCode } from '@/components/two-factor/read-qr-code';
import { RecoveryCodes } from '@/components/two-factor/recovery-codes';
import { SetupSteps } from '@/components/two-factor/setup-steps';
import { TypeAppCode } from '@/components/two-factor/type-app-code';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/screen-state';
import { TextSkeleton } from '@/components/ui/skeleton';
import { useNotify } from '@/hooks/use-notify';
import { accountApi, TWO_FACTOR_KEY } from '@/lib/account/account-api';
import { errorMessage } from '@/lib/api/api-error';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import type { TwoFactorSetup } from '@/lib/session/session-api';
import { mandatoryText, requiringClinics } from '@/lib/team/two-factor-rules';
import { cn } from '@/lib/utils';
import { SectionCard } from './section-card';

/** O que está em andamento na seção. */
type Work =
  | { kind: 'setup'; step: 'qr' | 'code'; setup: TwoFactorSetup }
  | { kind: 'codes'; codes: string[]; variant: 'activation' | 'renewal' };

type Dialog = 'activate' | 'disable' | 'renew';

function StatusCard({
  on,
  title,
  text,
  children,
}: {
  on: boolean;
  title: string;
  text: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3.5 rounded-xl border px-4 py-3.5',
        on
          ? 'border-success-soft-border bg-success-soft'
          : 'border-warning-soft-border bg-warning-strong',
      )}
    >
      <span
        className={cn(
          'flex size-10 flex-none items-center justify-center rounded-xl bg-surface',
          on ? 'text-success-text' : 'text-warning-strong-text',
        )}
      >
        <Icon name={on ? 'shieldCheck' : 'shieldAlert'} size={22} />
      </span>
      <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
        <strong className="text-[15px] font-semibold">{title}</strong>
        <span className="text-[13px] text-nav-text">{text}</span>
      </div>
      {children}
    </div>
  );
}

/** Ligar e desligar o código do aplicativo no login, e os códigos de recuperação. */
export function TwoFactorSection() {
  const { session, reload } = useSession();
  const client = useQueryClient();
  const notify = useNotify();
  const [work, setWork] = useState<Work | null>(null);
  const [dialog, setDialog] = useState<Dialog>('activate');
  const [open, setOpen] = useState(false);
  /** Cada abertura da janela começa com os campos vazios. */
  const [opening, setOpening] = useState(0);
  const query = useQuery({
    queryKey: TWO_FACTOR_KEY,
    queryFn: ({ signal }) => accountApi.twoFactor(signal),
  });
  const { data } = query;
  const isTeam = session?.user.platformRole != null;
  const requiring = session ? requiringClinics(session) : [];

  const show = (next: Dialog) => {
    setDialog(next);
    setOpening((count) => count + 1);
    setOpen(true);
  };
  const close = () => setOpen(false);
  /** A etiqueta do menu vem da sessão, e o cartão, da consulta. */
  const refresh = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: TWO_FACTOR_KEY }),
      reload(),
    ]);
  };

  const DIALOGS = {
    activate: {
      title: 'Ativar a verificação em duas etapas',
      description: 'Para ativar, confirme com a sua senha.',
      confirmLabel: 'Continuar',
      onConfirm: async ({ password }: { password: string }) => {
        const setup = await authApi.startTwoFactor(password);
        setWork({ kind: 'setup', step: 'qr', setup });
        close();
      },
    },
    disable: {
      title: 'Desligar a verificação em duas etapas',
      description: 'Para desligar, confirme com a senha e um código.',
      confirmLabel: 'Desligar',
      danger: true,
      withCode: true,
      onConfirm: async (proof: { password: string; code: string }) => {
        await accountApi.disableTwoFactor(proof);
        close();
        notify.success(
          'Verificação em duas etapas desligada. Mandamos um aviso de segurança por e-mail.',
        );
        await refresh();
      },
    },
    renew: {
      title: 'Gerar novos códigos de recuperação',
      description:
        'Confirme com a senha e um código. Os códigos antigos deixam de valer quando você gerar os novos.',
      confirmLabel: 'Gerar novos códigos',
      withCode: true,
      onConfirm: async (proof: { password: string; code: string }) => {
        const { recoveryCodes } = await accountApi.newRecoveryCodes(proof);
        setWork({ kind: 'codes', codes: recoveryCodes, variant: 'renewal' });
        close();
        await refresh();
      },
    },
  };

  let content: ReactNode;
  if (work?.kind === 'codes') {
    const isActivation = work.variant === 'activation';
    content = (
      <>
        {isActivation && (
          <>
            <StatusCard
              on={false}
              title="Ativando…"
              text="Recomendada para quem vê os dados de pacientes. Leva 2 minutos."
            />
            <SetupSteps current="codes" variant="profile" />
          </>
        )}
        <RecoveryCodes
          codes={work.codes}
          email={session?.user.email ?? ''}
          variant={work.variant}
          onFinish={() => {
            setWork(null);
            if (isActivation) {
              notify.success(
                'Verificação em duas etapas ligada. Mandamos um aviso de segurança por e-mail.',
              );
            }
          }}
        />
        <CodesLeaveGuard />
      </>
    );
  } else if (work?.kind === 'setup') {
    const { setup, step } = work;
    content = (
      <>
        <StatusCard
          on={false}
          title="Ativando…"
          text="Recomendada para quem vê os dados de pacientes. Leva 2 minutos."
        />
        <SetupSteps current={step} variant="profile" />
        {step === 'qr' ? (
          <ReadQrCode
            {...setup}
            onCancel={() => setWork(null)}
            onNext={() => setWork({ kind: 'setup', step: 'code', setup })}
          />
        ) : (
          <TypeAppCode
            compact
            onBack={() => setWork({ kind: 'setup', step: 'qr', setup })}
            onEnabled={(codes) => {
              setWork({ kind: 'codes', codes, variant: 'activation' });
              void refresh();
            }}
            onRestart={(message) => {
              notify.error(message);
              setWork(null);
            }}
            onAlreadyEnabled={async () => {
              await refresh();
              setWork(null);
            }}
          />
        )}
      </>
    );
  } else if (data?.enabled) {
    const since = data.enabledAt
      ? `Desde ${new Date(data.enabledAt).toLocaleDateString('pt-BR')}, com`
      : 'Com';
    content = (
      <>
        <StatusCard
          on
          title="Ligada"
          text={`${since} aplicativo autenticador. O login pede o código a cada entrada num aparelho.`}
        >
          {isTeam ? (
            <span className="text-[13px] font-medium text-success-text">
              Obrigatória para a equipe da plataforma
            </span>
          ) : (
            <Button
              variant="secondary"
              size="md"
              className="px-3 text-error-text"
              disabled={requiring.length > 0}
              onClick={() => show('disable')}
            >
              Desligar
            </Button>
          )}
          {requiring.length > 0 && (
            <p className="flex basis-full items-start gap-1.5 text-[13px] leading-[1.45] text-nav-text">
              <Icon
                name="lock"
                size={14}
                strokeWidth={2}
                className="mt-[3px]"
              />
              {mandatoryText(requiring.map(({ name }) => name))}
            </p>
          )}
        </StatusCard>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border px-4 py-3">
          <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-0.5">
            <h3 className="text-sm font-semibold">Códigos de recuperação</h3>
            <p className="text-[13px] text-subtle">
              {data.recoveryCodesLeft} de 10 disponíveis. Gere novos se
              estiverem acabando ou se acha que alguém viu.
            </p>
          </div>
          <Button
            variant="secondary"
            size="md"
            className="px-3"
            onClick={() => show('renew')}
          >
            Gerar novos códigos
          </Button>
        </div>
      </>
    );
  } else if (data) {
    content = (
      <StatusCard
        on={false}
        title="Desligada"
        text="Recomendada para quem vê os dados de pacientes. Leva 2 minutos."
      >
        <Button size="md" onClick={() => show('activate')}>
          Ativar a verificação
        </Button>
      </StatusCard>
    );
  } else if (query.isError) {
    content = (
      <ErrorState
        description={errorMessage(query.error)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  } else content = <TextSkeleton lines={3} />;

  return (
    <SectionCard
      title="Verificação em duas etapas"
      description="Além da senha, o login pede um código do aplicativo autenticador do seu celular. Se alguém descobrir a sua senha, ainda assim não entra."
    >
      {content}
      {opening > 0 && (
        <ConfirmIdentityDialog
          key={opening}
          open={open}
          onClose={close}
          {...DIALOGS[dialog]}
        />
      )}
    </SectionCard>
  );
}

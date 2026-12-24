import { Popover } from '@base-ui/react/popover';
import { useEffect, useRef } from 'react';
import { FloatingPanel } from '@/components/layout/floating-panel';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { usePanelOpen } from '@/hooks/use-panel-open';
import { usePerson, useSession } from '@/lib/session/session';
import {
  clockText,
  leftText,
  minutesLeft,
  spokenTime,
} from '@/lib/support/support-texts';
import type { SupportState } from '@/lib/support/use-support';
import { cn } from '@/lib/utils';

const BUTTON =
  'inline-flex h-[34px] flex-none items-center gap-1.5 rounded-[9px] px-3 text-[13px] font-medium whitespace-nowrap focus-visible:outline-support-text disabled:cursor-not-allowed disabled:opacity-60 max-md:h-11';
const SOLID = 'bg-white text-[#1a1a2e] hover:bg-[#f2f4f7]';
const OUTLINE = 'border border-white/55 text-support-text hover:bg-white/10';

/** A altura da faixa desce o menu e a barra do topo, que ficam presos. */
function useShellTop() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    const { style } = document.documentElement;
    const measure = () =>
      style.setProperty('--shell-top', `${bar.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => {
      observer.disconnect();
      style.removeProperty('--shell-top');
    };
  }, []);
  return ref;
}

function Timer({ support }: { support: SupportState }) {
  const { isTimeUp, isUnlocked, secondsLeft, unlockedSecondsLeft } = support;
  const minutes = minutesLeft(secondsLeft);
  const [text, spoken] = isTimeUp
    ? ['Tempo esgotado', 'Tempo esgotado']
    : isUnlocked
      ? [
          `Alterações: ${clockText(unlockedSecondsLeft)}`,
          `Alterações liberadas por mais ${spokenTime(unlockedSecondsLeft)}`,
        ]
      : [
          leftText(secondsLeft),
          `${minutes} ${minutes === 1 ? 'minuto restante' : 'minutos restantes'} no acesso`,
        ];
  return (
    <span
      role="timer"
      aria-label={spoken}
      className="inline-flex h-[30px] flex-none items-center gap-1.5 rounded-full bg-white/18 px-3 text-[13px] font-semibold whitespace-nowrap tabular-nums"
    >
      <Icon name="clock" size={14} strokeWidth={2} />
      {text}
    </span>
  );
}

interface SupportBarProps {
  support: SupportState;
  /** A trava está voltando. */
  locking: boolean;
  onUnlock: () => void;
  onLock: () => void;
  onSwitch: () => void;
  onEnd: () => void;
}

/** "Trocar usuário" e "Encerrar", dentro de "Mais", no celular. */
function MoreActions({
  onSwitch,
  onEnd,
}: Pick<SupportBarProps, 'onSwitch' | 'onEnd'>) {
  const [open, setOpen] = usePanelOpen();
  const items: [string, IconName, () => void][] = [
    ['Trocar usuário', 'swap', onSwitch],
    ['Encerrar', 'logout', onEnd],
  ];
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={cn(BUTTON, OUTLINE)}>
        <Icon name="more" size={16} strokeWidth={2} />
        Mais
      </Popover.Trigger>
      <FloatingPanel
        label="Mais do acesso de suporte"
        side="bottom"
        align="end"
        sideOffset={8}
        className="w-[220px] rounded-2xl text-[15px]"
      >
        <ul>
          {items.map(([label, icon, act]) => (
            <li key={label}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  act();
                }}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left -outline-offset-2 hover:bg-nav-hover"
              >
                <Icon name={icon} size={16} strokeWidth={2} />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}

/** A faixa de cima de todas as telas, enquanto alguém do suporte vê a clínica. */
export function SupportBar({
  support,
  locking,
  onUnlock,
  onLock,
  onSwitch,
  onEnd,
}: SupportBarProps) {
  const ref = useShellTop();
  const { name, role } = usePerson();
  const { clinic } = useSession();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const { view, isUnlocked, isTimeUp } = support;
  const change = isUnlocked ? (
    <button
      type="button"
      disabled={locking}
      onClick={onLock}
      className={cn(BUTTON, SOLID)}
    >
      Voltar para só leitura
    </button>
  ) : view.canUnlock && !isTimeUp ? (
    <button type="button" onClick={onUnlock} className={cn(BUTTON, SOLID)}>
      <Icon name="lock" size={14} strokeWidth={2} />
      Liberar alterações
    </button>
  ) : null;

  return (
    <div
      ref={ref}
      role="region"
      aria-label="Acesso de suporte"
      className={cn(
        'sticky top-0 z-40 flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5 text-support-text shadow-[0_2px_8px_rgb(16_24_40/25%)] md:px-5',
        isTimeUp
          ? 'bg-support-over-bg text-white'
          : isUnlocked
            ? 'bg-support-open-bg text-white'
            : 'bg-support-bg',
      )}
    >
      {isDesktop && (
        <span
          aria-hidden="true"
          className="flex size-8 flex-none items-center justify-center rounded-[9px] bg-white/16"
        >
          <Icon name="shield" strokeWidth={2} />
        </span>
      )}
      {isDesktop ? (
        <p className="flex min-w-0 flex-[1_1_380px] flex-col gap-px wrap-anywhere">
          <strong className="text-sm font-semibold">
            Acesso de suporte · você está vendo como {name} ({role})
          </strong>
          <span
            title={view.reason}
            className="line-clamp-2 text-[13px] text-support-muted"
          >
            {clinic?.name} ·{' '}
            {isUnlocked
              ? `alterações liberadas: cada ação fica na auditoria · ${view.reason}`
              : `só leitura · ${view.reason} · ficha, fotos e termos ficam ocultos`}
          </span>
        </p>
      ) : (
        <p className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight font-semibold wrap-anywhere">
          Vendo como {name}
        </p>
      )}
      <Timer support={support} />
      {isDesktop ? (
        <>
          {change}
          <button
            type="button"
            onClick={onSwitch}
            className={cn(BUTTON, OUTLINE)}
          >
            <Icon name="swap" size={14} strokeWidth={2} />
            Trocar usuário
          </button>
          <button type="button" onClick={onEnd} className={cn(BUTTON, OUTLINE)}>
            <Icon name="logout" size={14} strokeWidth={2} />
            Encerrar
          </button>
        </>
      ) : (
        <div className="flex w-full items-center justify-between gap-2">
          {change ?? <span className="text-[13px]">Só leitura</span>}
          <MoreActions onSwitch={onSwitch} onEnd={onEnd} />
        </div>
      )}
    </div>
  );
}

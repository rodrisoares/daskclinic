import { useId } from 'react';
import { useAccountTheme } from '@/lib/account/use-account-theme';
import type { Theme } from '@/lib/theme/theme';
import { useTheme } from '@/lib/theme/theme-context';
import { cn } from '@/lib/utils';
import { SectionCard } from './section-card';

/** A miniatura mostra sempre as cores do tema dela, e não as do tema em uso. */
const OPTIONS = [
  {
    theme: 'light',
    label: 'Claro',
    detail: '(padrão)',
    page: 'bg-[#f0f2f5]',
    nav: 'bg-white',
    card: 'bg-white',
    line: 'bg-[#1a1a2e]',
    brand: 'bg-[#1976d2]',
  },
  {
    theme: 'dark',
    label: 'Escuro',
    detail: '',
    page: 'bg-[#15181d]',
    nav: 'bg-[#1e2228]',
    card: 'bg-[#262b32]',
    line: 'bg-[#e6e8eb]',
    brand: 'bg-[#00c8ff]',
  },
] as const satisfies readonly { theme: Theme; [key: string]: string }[];

function Preview({ page, nav, card, line, brand }: (typeof OPTIONS)[number]) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex h-24 overflow-hidden rounded-[10px] border border-button-secondary-border',
        page,
      )}
    >
      <span className={cn('flex w-[46px] flex-col gap-1.5 px-1.5 py-2', nav)}>
        <span className={cn('h-1.5 rounded-[3px]', brand)} />
        <span className={cn('h-[5px] rounded-[3px] opacity-35', line)} />
        <span className={cn('h-[5px] rounded-[3px] opacity-35', line)} />
      </span>
      <span className="flex flex-1 flex-col gap-[7px] p-2.5">
        <span className={cn('h-[7px] w-3/5 rounded-[3px] opacity-80', line)} />
        <span className="flex gap-1.5">
          <span className={cn('h-8 flex-1 rounded-md', card)} />
          <span className={cn('h-8 flex-1 rounded-md', card)} />
        </span>
        <span className={cn('h-3 w-2/5 rounded-sm', brand)} />
      </span>
    </span>
  );
}

/** A escolha do tema, que muda na hora e fica guardada na conta. */
export function ThemeSection() {
  const { theme } = useTheme();
  const saveTheme = useAccountTheme();
  const name = useId();
  return (
    <SectionCard
      title="Tema"
      description="Vale só para você, em todos os aparelhos e em todas as suas clínicas. Também dá para trocar pelo botão de sol e lua na barra do topo, ao lado do sino. O link público fica sempre no tema claro, com a cor da clínica."
    >
      <fieldset className="min-w-0">
        <legend className="sr-only">Tema</legend>
        <div className="grid grid-cols-2 gap-3.5 md:grid-cols-[repeat(2,minmax(0,280px))]">
          {OPTIONS.map((option) => (
            <label
              key={option.theme}
              className="flex cursor-pointer flex-col gap-2.5 rounded-xl border border-button-secondary-border p-3 has-checked:border-brand has-checked:bg-info-soft has-checked:ring-[0.5px] has-checked:ring-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus-ring"
            >
              <Preview {...option} />
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <input
                  type="radio"
                  name={name}
                  checked={theme === option.theme}
                  onChange={() => saveTheme(option.theme)}
                  className="size-[18px] cursor-pointer accent-brand"
                />
                {option.label}
                {option.detail && (
                  <span className="font-normal text-subtle">
                    {option.detail}
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-[13px] text-subtle">
        O escuro usa grafite com ciano, as mesmas cores do DaskFinances, e
        mantém o contraste AA. Muda na hora, sem salvar.
      </p>
    </SectionCard>
  );
}

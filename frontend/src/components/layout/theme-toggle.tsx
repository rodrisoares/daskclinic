import { Icon } from '@/components/icon';
import type { Theme } from '@/lib/theme/theme';
import { useTheme } from '@/lib/theme/theme-context';

/** O botão de sol e lua, ao lado do sino. A troca vale na hora. */
export function ThemeToggle({
  className,
  onChange,
}: {
  className: string;
  /** Quem guarda a escolha. Sem ele, ela fica só neste aparelho. */
  onChange?: (theme: Theme) => void;
}) {
  const { theme, setTheme } = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  const name = next === 'dark' ? 'tema escuro' : 'tema claro';

  return (
    <button
      type="button"
      aria-label={`Mudar para o ${name}`}
      title={name === 'tema escuro' ? 'Tema escuro' : 'Tema claro'}
      onClick={() => (onChange ?? setTheme)(next)}
      className={className}
    >
      <Icon name={next === 'dark' ? 'moon' : 'sun'} size={20} />
    </button>
  );
}

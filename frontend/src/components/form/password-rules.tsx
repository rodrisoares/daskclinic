import { useWatch } from 'react-hook-form';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Icon } from '@/components/icon';
import { PASSWORD_RULES } from '@/lib/forms/new-password';
import { cn } from '@/lib/utils';
import { PasswordField } from './text-fields';

function PasswordRules({ password }: { password: string }) {
  return (
    <ul
      aria-label="Regras da senha"
      className="mt-0.5 grid grid-cols-2 gap-x-3 gap-y-1.5"
    >
      {PASSWORD_RULES.map(({ label, test }) => {
        const done = test(password);
        return (
          <li
            key={label}
            className={cn(
              'flex items-center gap-2 text-[13px]',
              done ? 'text-tag-success-text' : 'text-subtle',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'flex size-[18px] flex-none items-center justify-center rounded-full',
                done
                  ? 'bg-tag-success-text text-surface'
                  : 'border-[1.5px] border-input-border',
              )}
            >
              {done && <Icon name="check" size={12} strokeWidth={3} />}
            </span>
            <span>
              {label}
              <span className="sr-only">: {done ? 'cumprida' : 'falta'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface NewPasswordFieldsProps<Values extends FieldValues, Output> {
  control: Control<Values, unknown, Output>;
}

/** "Senha nova", com as regras à vista, e a repetição dela. */
export function NewPasswordFields<
  Values extends FieldValues & { newPassword: string; confirmation: string },
  Output,
>({ control }: NewPasswordFieldsProps<Values, Output>) {
  const name = 'newPassword' as FieldPath<Values>;
  const password = useWatch({ control, name }) as string;
  return (
    <>
      <PasswordField
        control={control}
        name={name}
        label="Senha nova"
        autoComplete="new-password"
        details={<PasswordRules password={password} />}
      />
      <PasswordField
        control={control}
        name={'confirmation' as FieldPath<Values>}
        label="Repita a senha nova"
        autoComplete="new-password"
      />
    </>
  );
}

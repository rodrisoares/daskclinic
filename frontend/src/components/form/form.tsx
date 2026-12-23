import { type ReactNode, useEffect, useRef } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { Notice } from '@/components/ui/notice';
import { cn } from '@/lib/utils';

interface FormProps<Values extends FieldValues, Output> {
  /** O que o `useZodForm()` devolve. */
  form: UseFormReturn<Values, unknown, Output>;
  onSubmit: (values: Output) => void | Promise<void>;
  /** Para o botão de salvar que fica fora, no fim da janela: `form="..."`. */
  id?: string;
  className?: string;
  children: ReactNode;
}

/**
 * O formulário. Leva o foco ao primeiro campo com erro, ignora um segundo envio
 * enquanto salva e mostra em cima o erro que é do formulário todo, rolando até
 * ele quando o botão está longe:
 * `form.setError('root', { message })`.
 */
export function Form<Values extends FieldValues, Output>({
  form,
  onSubmit,
  id,
  className,
  children,
}: FormProps<Values, Output>) {
  const { errors, isSubmitting } = form.formState;
  const notice = useRef<HTMLDivElement>(null);
  const rootError = errors.root;
  useEffect(() => {
    if (rootError) notice.current?.scrollIntoView({ block: 'nearest' });
  }, [rootError]);
  return (
    <form
      id={id}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // Um formulário dentro de uma janela não envia o da tela de trás.
        event.stopPropagation();
        if (!isSubmitting) void form.handleSubmit(onSubmit)(event);
      }}
      className={cn('flex flex-col gap-4', className)}
    >
      {errors.root?.message && (
        <div ref={notice} className="scroll-my-20">
          <Notice tone="error">{errors.root.message}</Notice>
        </div>
      )}
      {children}
    </form>
  );
}

import { useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { z } from 'zod';
import { EntryHeading } from '@/components/entry/entry-heading';
import { CodeField } from '@/components/form/code-field';
import type { CodeKind } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  APP_CODE_HINT,
  APP_CODE_INCOMPLETE,
  RECOVERY_CODE_INCOMPLETE,
  USE_APP_CODE,
  USE_RECOVERY_CODE,
} from '@/lib/session/two-factor-messages';

const TEXTS = {
  app: {
    intro:
      'Abra o app autenticador no celular e digite o código de 6 números da DaskClinic.',
    label: 'Código do app',
    hint: APP_CODE_HINT,
    other: USE_RECOVERY_CODE,
    schema: z.object({ code: z.string().length(6, APP_CODE_INCOMPLETE) }),
  },
  recovery: {
    intro:
      'Digite um dos 10 códigos de recuperação que você guardou ao ativar a verificação. Cada código vale uma vez só.',
    label: 'Código de recuperação',
    hint: 'O código usado deixa de valer. Depois de entrar, você vê em Meu perfil quantos ainda restam e pode gerar 10 novos.',
    other: USE_APP_CODE,
    schema: z.object({
      code: z.string().length(9, RECOVERY_CODE_INCOMPLETE),
    }),
  },
};

const attemptsText = (left: number) =>
  `Código incorreto. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}; depois, entre com a senha de novo.`;

interface CodeFormProps {
  kind: CodeKind;
  /** Confere o código na API e entra. */
  onCode: (code: string) => Promise<void>;
  /** As tentativas que restam, contadas nos dois tipos de código. */
  attemptsLeftRef: RefObject<number | null>;
}

function CodeForm({ kind, onCode, attemptsLeftRef }: CodeFormProps) {
  const { schema, label, hint } = TEXTS[kind];
  const form = useZodForm(schema, { code: '' });

  const messageOf = (error: unknown): string => {
    if (!(error instanceof ApiError)) return errorMessage(error);
    if (error.code === 'TWO_FACTOR_CODE_INVALID') {
      const left = (error.details as { attemptsLeft?: number } | null)
        ?.attemptsLeft;
      attemptsLeftRef.current = left ?? null;
      if (left !== undefined) return attemptsText(left);
    }
    // A API encerra a etapa no 5º erro e também aos 5 minutos.
    if (
      error.code === 'TWO_FACTOR_TICKET_INVALID' &&
      attemptsLeftRef.current === 1
    ) {
      return 'Foram 5 tentativas erradas. Por segurança, entre com a senha de novo.';
    }
    return error.message;
  };

  return (
    <Form
      form={form}
      className="gap-5"
      onSubmit={async ({ code }) => {
        try {
          await onCode(code);
        } catch (error) {
          form.resetField('code');
          form.setError(
            'code',
            { type: 'api', message: messageOf(error) },
            { shouldFocus: true },
          );
        }
      }}
    >
      <CodeField
        control={form.control}
        name="code"
        kind={kind}
        label={label}
        hint={hint}
      />
      <Button
        type="submit"
        size="xl"
        loading={form.formState.isSubmitting}
        loadingText="Confirmando..."
      >
        Confirmar e entrar
      </Button>
    </Form>
  );
}

/** O passo do código, depois da senha certa: no login e no convite. */
export function CodeStep({
  onCode,
  back,
}: {
  onCode: (code: string) => Promise<void>;
  /** O "Voltar para a senha". */
  back: ReactNode;
}) {
  const [kind, setKind] = useState<CodeKind>('app');
  const attemptsLeftRef = useRef<number | null>(null);

  return (
    <>
      <EntryHeading icon="shieldCheck" title="Verificação em duas etapas">
        {TEXTS[kind].intro}
      </EntryHeading>
      <CodeForm key={kind} {...{ kind, onCode, attemptsLeftRef }} />
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setKind(kind === 'app' ? 'recovery' : 'app')}
          className="min-h-8 text-sm font-medium text-link underline hover:no-underline"
        >
          {TEXTS[kind].other}
        </button>
        {back}
      </div>
      <p className="border-t border-surface-border pt-3.5 text-center text-[13px] leading-normal text-muted-foreground">
        Esta etapa vale 5 minutos, com 5 tentativas; depois, entre com a senha
        de novo. Perdeu o celular e os códigos?{' '}
        <SoonLink>Fale com o suporte</SoonLink>.
      </p>
    </>
  );
}

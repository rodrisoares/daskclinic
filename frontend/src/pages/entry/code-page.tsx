import { useRef, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { CodeField } from '@/components/form/code-field';
import type { CodeKind } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { SoonLink } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { useSession } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import {
  APP_CODE_HINT,
  APP_CODE_INCOMPLETE,
} from '@/lib/session/two-factor-messages';

const TEXTS = {
  app: {
    intro:
      'Abra o app autenticador no celular e digite o código de 6 números da DaskClinic.',
    label: 'Código do app',
    hint: APP_CODE_HINT,
    other: 'Sem o celular? Use um código de recuperação',
    schema: z.object({ code: z.string().length(6, APP_CODE_INCOMPLETE) }),
  },
  recovery: {
    intro:
      'Digite um dos 10 códigos de recuperação que você guardou ao ativar a verificação. Cada código vale uma vez só.',
    label: 'Código de recuperação',
    hint: 'O código usado deixa de valer. Depois de entrar, você vê em Meu perfil quantos ainda restam e pode gerar 10 novos.',
    other: 'Usar o código do app',
    schema: z.object({
      code: z
        .string()
        .length(
          9,
          'Confira o código: são 8 letras ou números, no formato XXXX-XXXX.',
        ),
    }),
  },
};

const attemptsText = (left: number) =>
  `Código incorreto. ${left === 1 ? 'Resta 1 tentativa' : `Restam ${left} tentativas`}; depois, entre com a senha de novo.`;

interface CodeFormProps {
  kind: CodeKind;
  ticket: string;
  /** As tentativas que restam, contadas nos dois tipos de código. */
  attemptsLeftRef: React.RefObject<number | null>;
}

function CodeForm({ kind, ticket, attemptsLeftRef }: CodeFormProps) {
  const { signedIn } = useSession();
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
          const answer = await authApi.loginCode(ticket, code);
          if (answer.status === 'SIGNED_IN') signedIn(answer.session);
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

/** A segunda etapa do login, depois da senha certa. */
export function CodePage() {
  const { status, destination } = useSession();
  const location = useLocation();
  const { ticket, email } = (location.state ?? {}) as {
    ticket?: string;
    email?: string;
  };
  const [kind, setKind] = useState<CodeKind>('app');
  const attemptsLeftRef = useRef<number | null>(null);

  if (status === 'in') return <Navigate to={destination} replace />;
  if (!ticket) return <Navigate to={ENTRY.login} replace />;

  return (
    <EntryPage title="Verificação em duas etapas">
      <EntryHeading icon="shieldCheck" title="Verificação em duas etapas">
        {TEXTS[kind].intro}
      </EntryHeading>
      <CodeForm key={kind} {...{ kind, ticket, attemptsLeftRef }} />
      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={() => setKind(kind === 'app' ? 'recovery' : 'app')}
          className="min-h-8 text-sm font-medium text-link underline hover:no-underline"
        >
          {TEXTS[kind].other}
        </button>
        <Link
          to={ENTRY.login}
          replace
          state={{ email }}
          className="text-sm text-link underline hover:no-underline"
        >
          Voltar para a senha
        </Link>
      </div>
      <p className="border-t border-surface-border pt-3.5 text-center text-[13px] leading-normal text-muted-foreground">
        Esta etapa vale 5 minutos, com 5 tentativas; depois, entre com a senha
        de novo. Perdeu o celular e os códigos?{' '}
        <SoonLink>Fale com o suporte</SoonLink>.
      </p>
    </EntryPage>
  );
}

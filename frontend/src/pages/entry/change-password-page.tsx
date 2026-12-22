import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { EntryPerson } from '@/components/entry/entry-person';
import { Form } from '@/components/form/form';
import { NewPasswordFields } from '@/components/form/password-rules';
import { PasswordField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { UserAvatar } from '@/components/user-avatar';
import { ApiError } from '@/lib/api/api-error';
import { formatDateTime } from '@/lib/format/format';
import { checkConfirmation, newPasswordFields } from '@/lib/forms/new-password';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ENTRY } from '@/lib/navigation/entry-paths';
import { initialsOf, personColor } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { Person } from '@/lib/session/session';
import { authApi } from '@/lib/session/session-api';
import type { SessionView } from '@/lib/session/session-api';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Digite a senha temporária.'),
    ...newPasswordFields,
  })
  .superRefine((values, context) => {
    if (values.newPassword && values.newPassword === values.currentPassword) {
      context.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'A senha nova precisa ser diferente da temporária.',
      });
    }
    checkConfirmation(values, context);
  });

/** O que a API conta de uma senha temporária que venceu. */
interface Expired {
  expiredAt: string;
  setById?: string | null;
  setByName?: string | null;
  clinicName?: string | null;
}

/** "09/12/2026, às 08:30" */
const deadline = (iso: string) =>
  formatDateTime(new Date(iso)).replace(' às ', ', às ');

/** "da Clínica Modelo", mas "de Instituto Aurora". */
const ofClinic = (name: string) =>
  /^cl[ií]nica\b/i.test(name) ? `da ${name}` : `de ${name}`;

function TempPasswordExpired({ expired }: { expired: Expired }) {
  const { setById, setByName, clinicName } = expired;
  return (
    <EntryPage title="A senha temporária venceu" width="md">
      <EntryHeading
        icon="hourglass"
        tone="warning"
        title="A senha temporária venceu"
      >
        Ela valia 24 horas, até {deadline(expired.expiredAt)}. Por segurança,
        não dá mais para usá-la.
      </EntryHeading>
      <div className="flex items-start gap-3 rounded-xl border border-surface-border bg-surface-raised px-4 py-3.5 text-sm leading-normal text-label">
        {setByName && (
          <UserAvatar
            initials={initialsOf(setByName)}
            color={personColor(setById ?? setByName)}
            className="size-9 text-[13px]"
          />
        )}
        <p>
          <strong className="font-semibold text-foreground">
            Peça uma senha nova{' '}
            {setByName ? `para ${setByName}` : 'a quem criou o seu acesso'}
          </strong>
          {setByName && clinicName && `, dono(a) ${ofClinic(clinicName)}`}. A
          senha nova é criada em Administração › Usuários, e você entra de novo
          com ela.
        </p>
      </div>
      <Link
        to={ENTRY.login}
        className={buttonStyles({ variant: 'secondary', size: 'xl' })}
      >
        Voltar para entrar
      </Link>
    </EntryPage>
  );
}

function ChangeForm({
  session,
  person,
  onExpired,
}: {
  session: SessionView;
  person: Person;
  onExpired: (expired: Expired) => void;
}) {
  const { reload } = useSession();
  const form = useZodForm(schema, {
    currentPassword: '',
    newPassword: '',
    confirmation: '',
  });
  const setBy = session.tempPassword?.setByName;
  const expiresAt = session.tempPassword?.expiresAt;

  return (
    <EntryPage
      title="Criar a sua senha"
      width="md"
      top={<EntryPerson person={person} />}
    >
      <EntryHeading badge="Primeiro acesso" title="Crie a sua senha">
        {setBy
          ? `${setBy} criou o seu acesso com uma senha temporária.`
          : 'O seu acesso foi criado com uma senha temporária.'}{' '}
        Antes de começar, troque por uma senha só sua.
      </EntryHeading>
      <Form
        form={form}
        onSubmit={async ({ currentPassword, newPassword }) => {
          try {
            await authApi.changePassword(currentPassword, newPassword);
            await reload(true);
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'TEMP_PASSWORD_EXPIRED' && expiresAt) {
              onExpired({
                expiredAt: expiresAt,
                setByName: setBy,
                clinicName: session.clinics[0]?.name,
              });
            } else if (code === 'INVALID_PASSWORD') {
              form.setError(
                'currentPassword',
                { type: 'api', message: 'Senha incorreta.' },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
          }
        }}
      >
        <PasswordField
          control={form.control}
          name="currentPassword"
          label="Senha temporária"
          autoComplete="current-password"
          hint={
            expiresAt &&
            `A que ${setBy ?? 'você recebeu'}${setBy ? ' passou para você' : ''}. Ela vale até ${deadline(expiresAt)}.`
          }
        />
        <NewPasswordFields control={form.control} />
        <EntryNote>
          Até trocar a senha, o restante do sistema fica bloqueado. Ninguém
          {person.clinics.length > 0 && ' da clínica'} fica sabendo a sua senha
          nova.
        </EntryNote>
        <Button
          type="submit"
          size="xl"
          loading={form.formState.isSubmitting}
          loadingText="Salvando..."
          className="mt-1"
        >
          Salvar e continuar
          <Icon name="arrowRight" strokeWidth={2} />
        </Button>
      </Form>
    </EntryPage>
  );
}

/** A troca obrigatória da senha temporária, no primeiro acesso. */
export function ChangePasswordPage() {
  const { session, person, destination } = useSession();
  const location = useLocation();
  const given = (location.state as { expired?: Expired | null } | null)
    ?.expired;
  const [expired, setExpired] = useState<Expired | null>(null);

  const dead = expired ?? (session ? null : given);
  if (dead) return <TempPasswordExpired expired={dead} />;
  if (!session || !person || session.pending !== 'CHANGE_PASSWORD') {
    return <Navigate to={destination} replace />;
  }
  return (
    <ChangeForm session={session} person={person} onExpired={setExpired} />
  );
}

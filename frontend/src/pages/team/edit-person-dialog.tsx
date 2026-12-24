import { useId, useState } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import {
  MaskedField,
  PasswordField,
  TextField,
} from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { applyMask } from '@/lib/format/masks';
import { cellPhone, email, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { firstNameOf } from '@/lib/session/person';
import { attends, dateText, lacksSeat } from '@/lib/team/people';
import type { TeamPerson } from '@/lib/team/people';
import type { TeamViewer } from '@/lib/team/person-actions';
import { teamApi } from '@/lib/team/team-api';
import type { PersonChanges, TeamSeats } from '@/lib/team/team-api';
import { useTeamAction } from '@/lib/team/use-team';
import { Field } from '@/components/form/field';
import { CONTROL } from '@/components/form/control-styles';
import { CLOSED_TEXT } from '@/lib/support/support-texts';
import { useIsSupport } from '@/lib/support/use-support';
import { SeatBlock } from './seat-block';

const schema = z.object({
  name: requiredText('Digite o nome completo.', 120),
  phone: cellPhone(),
  email: email('Digite o e-mail.', 'Digite um e-mail válido.'),
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

interface EditPersonDialogProps {
  open: boolean;
  onClose: () => void;
  person: TeamPerson;
  seats: TeamSeats;
  viewer: TeamViewer;
  timeZone: string;
}

/** "Editar dados", de uma conta ou de um convite. Pede a senha de quem edita. */
export function EditPersonDialog({
  open,
  onClose,
  person,
  seats,
  viewer,
  timeZone,
}: EditPersonDialogProps) {
  const id = useId();
  const run = useTeamAction();
  const notify = useNotify();
  const { member } = person;
  // O e-mail é o login: o suporte não o troca. O do convite, sim.
  const isEmailClosed = useIsSupport() && member !== null;
  const [pendingEmail, setPendingEmail] = useState(
    member?.pendingEmail ?? null,
  );
  const [canceling, setCanceling] = useState(false);
  const form = useZodForm(schema, {
    name: person.name,
    phone: applyMask('phone', member?.phone ?? ''),
    email: person.email,
    password: '',
  });
  const { isSubmitting, isDirty } = form.formState;
  const typed = form.watch();
  const typedEmail = typed.email.trim().toLowerCase();
  const changesEmail = typedEmail !== person.email.toLowerCase();
  const isSame =
    typed.name.trim().replace(/\s+/g, ' ') === person.name &&
    !changesEmail &&
    (!member || typed.phone === applyMask('phone', member.phone ?? ''));
  const busy = isSubmitting || canceling;
  // O convite vencido já soltou a vaga: um novo precisa de outra.
  const needsSeat =
    person.situation === 'expired' &&
    changesEmail &&
    attends(person.role, person.alsoAttends);
  const lacks = lacksSeat(needsSeat, seats);
  const firstName = firstNameOf(person.name);

  const cancelChange = async () => {
    setCanceling(true);
    try {
      await run(() => teamApi.cancelEmailChange(person.id));
      setPendingEmail(null);
      notify.success(`Troca de e-mail de ${person.name} cancelada.`);
    } catch (error) {
      notify.apiError(error);
    } finally {
      setCanceling(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Editar dados de ${person.name}`}
      width={580}
      dirty={isDirty}
      busy={busy}
      footer={
        <>
          <ModalCancel busy={busy} />
          <Button
            type="submit"
            form={id}
            disabled={isSame || lacks}
            loading={isSubmitting}
            loadingText="Salvando..."
          >
            Salvar
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        className="gap-3.5"
        onSubmit={async ({ name, phone, email: typedAddress, password }) => {
          if (isSame || lacks) return;
          const address = typedAddress ?? '';
          const hasNewEmail = address !== person.email.toLowerCase();
          const changes: PersonChanges = {
            password,
            ...(name !== person.name && { name }),
            ...(hasNewEmail && { email: address }),
          };
          try {
            if (member) {
              await run(() =>
                teamApi.update(person.id, {
                  ...changes,
                  ...(phone !== member.phone && { phone }),
                }),
              );
              notify.success(
                [
                  `Dados de ${name} salvos.`,
                  hasNewEmail && `O código de confirmação foi para ${address}.`,
                  'A pessoa recebeu um aviso de segurança, e a mudança foi para a auditoria.',
                ]
                  .filter(Boolean)
                  .join(' '),
              );
            } else {
              const { invites } = await run(() =>
                teamApi.updateInvite(person.id, changes),
              );
              const until = invites.find((item) => item.id === person.id);
              notify.success(
                hasNewEmail && until
                  ? `Convite de ${name} corrigido e enviado de novo para ${address}. Vale até ${dateText(until.expiresAt, timeZone)}; o link anterior parou de funcionar. A mudança foi para a auditoria.`
                  : `Dados de ${name} salvos. A mudança foi para a auditoria.`,
              );
            }
            onClose();
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'NO_FREE_SEAT') return;
            if (code === 'INVALID_PASSWORD') {
              form.setError(
                'password',
                { type: 'api', message: 'Senha incorreta.' },
                { shouldFocus: true },
              );
            } else if (code === 'ALREADY_EXISTS') {
              form.setError(
                'email',
                { type: 'api', message: errorMessage(error) },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
          }
        }}
      >
        <TextField
          control={form.control}
          name="name"
          label="Nome completo"
          autoComplete="off"
          maxLength={120}
        />
        <div
          className={
            member
              ? 'grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]'
              : undefined
          }
        >
          {member && (
            <MaskedField
              control={form.control}
              name="phone"
              label="Celular"
              mask="phone"
              autoComplete="off"
            />
          )}
          {isEmailClosed ? (
            <Field label="E-mail de acesso" hint={CLOSED_TEXT}>
              {(attributes) => (
                <input
                  {...attributes}
                  type="email"
                  disabled
                  value={person.email}
                  className={CONTROL}
                />
              )}
            </Field>
          ) : (
            <TextField
              control={form.control}
              name="email"
              type="email"
              label="E-mail de acesso"
              autoComplete="off"
            />
          )}
        </div>
        {pendingEmail && (
          <p className="text-xs leading-[1.4] font-medium wrap-anywhere text-tag-warning-text">
            E-mail novo aguardando confirmação: {pendingEmail}.{' '}
            {!isEmailClosed && (
              <button
                type="button"
                aria-disabled={busy || undefined}
                onClick={() => !busy && void cancelChange()}
                className="text-link underline hover:no-underline max-md:inline-block max-md:py-1.5"
              >
                Cancelar a troca
              </button>
            )}
          </p>
        )}
        {member && (
          <Notice>
            Nome e celular são da conta e mudam em todas as clínicas de{' '}
            {firstName}.
          </Notice>
        )}
        {changesEmail && typedEmail !== '' && (
          <Notice>
            {member
              ? `O acesso só passa para o e-mail novo depois que ${firstName} confirmar o código enviado a ele. Até lá, continua o ${person.email}, que recebe um aviso.`
              : 'Corrigir o e-mail cancela o link anterior e manda um convite novo, que vale 7 dias.'}
          </Notice>
        )}
        {needsSeat && (
          <SeatBlock
            seats={seats}
            viewer={viewer}
            who="A pessoa ocupa {v} já com o convite pendente."
          />
        )}
        <PasswordField
          control={form.control}
          name="password"
          label="Sua senha, para confirmar"
          autoComplete="current-password"
        />
      </Form>
    </Modal>
  );
}

import { useId } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { PasswordField, TextField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { email, requiredText } from '@/lib/forms/schemas';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { clinicsApi } from '@/lib/platform/clinics-api';
import type { ClinicDetail, HolderInvite } from '@/lib/platform/clinics-api';
import { platformDate } from '@/lib/platform/platform-days';
import { useClinicAction } from '@/lib/platform/use-platform';
import type { ClinicDialogProps } from './block-dialogs';
import { resendLabel, useResendInvite } from './use-resend-invite';
import { useDialog } from '@/hooks/use-dialog';

const schema = z.object({
  name: requiredText('Escreva o nome de quem vai ser titular.', 120),
  email: email(
    'Escreva o e-mail de quem vai ser titular.',
    'Confira o e-mail. Ele precisa ter @ e um domínio, como nome@exemplo.com.',
  ),
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

function FixInviteDialog({
  open,
  onClose,
  clinic,
  invite,
}: ClinicDialogProps & { invite: HolderInvite }) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const form = useZodForm(schema, {
    name: invite.name,
    email: invite.email,
    password: '',
  });
  const { isDirty, isSubmitting } = form.formState;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Corrigir o convite"
      subtitle={clinic.name}
      width={560}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button
            type="submit"
            form={id}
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
        onSubmit={async ({ name, email: address, password }) => {
          try {
            const { inviteLink } = await run(() =>
              clinicsApi.updateInvite(clinic.id, {
                name,
                email: address ?? '',
                password,
              }),
            );
            onClose();
            notify.success(
              inviteLink
                ? `Convite enviado para ${address}. O link anterior parou de funcionar.`
                : 'Nome corrigido. O convite continua o mesmo.',
            );
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'ALREADY_EXISTS') {
              form.setError(
                'email',
                { type: 'api', message: (error as ApiError).message },
                { shouldFocus: true },
              );
            } else setPasswordError(form, error);
          }
        }}
      >
        <TextField
          control={form.control}
          name="name"
          label="Nome de quem vai ser titular"
          autoComplete="off"
          maxLength={120}
        />
        <TextField
          control={form.control}
          name="email"
          type="email"
          label="E-mail"
          autoComplete="off"
          hint="Com outro e-mail, sai um convite novo, que vale 7 dias, e o link anterior para de funcionar."
        />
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

const STATUS: Record<
  HolderInvite['status'],
  { label: string; tone: 'info' | 'warning' }
> = {
  PENDING: { label: 'Pendente', tone: 'info' },
  EXPIRED: { label: 'Vencido', tone: 'warning' },
  DECLINED: { label: 'Recusado', tone: 'warning' },
};

/** O convite de quem vai ser titular, enquanto ninguém aceitou. */
export function HolderInviteCard({
  clinic,
  invite,
  canAct,
}: {
  clinic: ClinicDetail;
  invite: HolderInvite;
  canAct: boolean;
}) {
  const { resend, working, left } = useResendInvite(clinic);
  const dialog = useDialog();
  const { status, sentAt, expiresAt, newInviteRequestedAt } = invite;
  const sent = `Enviado em ${platformDate(sentAt)}`;
  const when =
    status === 'DECLINED'
      ? `${sent} · a pessoa recusou`
      : `${sent} · ${status === 'EXPIRED' ? 'venceu em' : 'vale até'} ${platformDate(expiresAt)}`;
  return (
    <SectionCard
      icon="mail"
      title="Convite de quem vai ser titular"
      action={
        <StatusTag tone={STATUS[status].tone}>{STATUS[status].label}</StatusTag>
      }
    >
      <div className="flex flex-col gap-1 text-sm leading-[1.45]">
        <strong className="font-semibold wrap-anywhere">
          {invite.name} · {invite.email}
        </strong>
        <span className="text-subtle">{when}</span>
        {newInviteRequestedAt && status === 'EXPIRED' && (
          <span className="text-warning-soft-text">
            Pediu um convite novo em {platformDate(newInviteRequestedAt)}.
          </span>
        )}
        <span className="text-label">
          O teste de 7 dias começa quando o convite for aceito.
        </span>
      </div>
      {canAct && (
        <div className="flex flex-wrap gap-2.5 max-md:flex-col max-md:[&>button]:h-12">
          <Button
            size="md"
            loading={working}
            disabled={left > 0}
            onClick={() => void resend()}
          >
            {resendLabel(left)}
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={() => dialog.show(true)}
          >
            Corrigir nome ou e-mail
          </Button>
        </div>
      )}
      {dialog.round > 0 && (
        <FixInviteDialog
          key={dialog.round}
          {...dialog.props}
          {...{ clinic, invite }}
        />
      )}
    </SectionCard>
  );
}

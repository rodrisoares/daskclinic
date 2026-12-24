import { useId } from 'react';
import type { ReactNode } from 'react';
import type { Control, FieldValues } from 'react-hook-form';
import { z } from 'zod';
import { SelectField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import {
  PasswordField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { email, requiredText } from '@/lib/forms/schemas';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { IDENTITY_PROOFS, optionsOf } from '@/lib/platform/clinic-texts';
import { clinicsApi, MAX_REASON } from '@/lib/platform/clinics-api';
import type { ClinicMember, IdentityProof } from '@/lib/platform/clinics-api';
import { useClinicAction } from '@/lib/platform/use-platform';
import type { ClinicDialogProps } from './block-dialogs';
import { EffectList } from './platform-parts';

type MemberDialogProps = ClinicDialogProps & { member: ClinicMember };

/** O que toda ação numa pessoa pede: como a identidade foi vista e por quê. */
const proofFields = {
  identity: z.string().min(1, 'Escolha como a identidade foi confirmada.'),
  reason: requiredText(
    'Escreva o motivo. Ele fica na auditoria da plataforma.',
    MAX_REASON,
  ),
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
};

const NO_PROOF = { identity: '', reason: '', password: '' };

function ProofFields<Values extends FieldValues & typeof NO_PROOF, Output>({
  control,
  example,
  children,
}: {
  control: Control<Values, unknown, Output>;
  example: string;
  /** Entre o motivo e a senha. */
  children: ReactNode;
}) {
  // Os três nomes existem em todo formulário que usa estes campos.
  const shared = control as unknown as Control<
    typeof NO_PROOF,
    unknown,
    typeof NO_PROOF
  >;
  return (
    <>
      <SelectField
        control={shared}
        name="identity"
        label="Como a identidade foi confirmada"
        placeholder="Escolha como"
        options={optionsOf(IDENTITY_PROOFS)}
      />
      <TextareaField
        control={shared}
        name="reason"
        label="Motivo"
        hint={example}
      />
      {children}
      <PasswordField
        control={shared}
        name="password"
        label="Sua senha, para confirmar"
        autoComplete="current-password"
      />
    </>
  );
}

const emailSchema = (member: ClinicMember, others: ClinicMember[]) =>
  z.object({
    newEmail: email(
      'Escreva um e-mail novo válido.',
      'Escreva um e-mail novo válido.',
    ).superRefine((value, context) => {
      const message =
        value === member.email.toLowerCase()
          ? 'O e-mail novo é igual ao atual.'
          : others.some((other) => other.email.toLowerCase() === value)
            ? 'Esse e-mail já é de outra pessoa da clínica.'
            : '';
      if (message) context.addIssue({ code: 'custom', message });
    }),
    ...proofFields,
  });

/** A troca do e-mail de acesso, para quem perdeu o antigo. */
export function ChangeEmailDialog({
  open,
  onClose,
  clinic,
  member,
}: MemberDialogProps) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const others = clinic.members.filter((other) => other.id !== member.id);
  const form = useZodForm(emailSchema(member, others), {
    newEmail: '',
    ...NO_PROOF,
  });
  const { isDirty, isSubmitting } = form.formState;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Trocar o e-mail de acesso de ${member.name}`}
      width={600}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button
            type="submit"
            form={id}
            loading={isSubmitting}
            loadingText="Enviando..."
          >
            Trocar o e-mail
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async ({ newEmail, identity, reason, password }) => {
          try {
            await run(() =>
              clinicsApi.changeEmail(clinic.id, member.id, {
                newEmail: newEmail ?? '',
                identity: identity as IdentityProof,
                reason,
                password,
              }),
            );
            onClose();
            notify.success(
              `Link de confirmação enviado para ${newEmail}. Até a confirmação, vale o e-mail atual.`,
            );
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'ALREADY_EXISTS' || code === 'EMAIL_UNCHANGED') {
              form.setError(
                'newEmail',
                { type: 'api', message: (error as ApiError).message },
                { shouldFocus: true },
              );
            } else setPasswordError(form, error);
          }
        }}
      >
        <Notice tone="warning">
          Use só em suporte, depois de confirmar a identidade da pessoa. É para
          quem perdeu o acesso ao e-mail e não conseguiu resolver com a clínica.
        </Notice>
        <dl className="flex flex-col gap-0.5 text-sm">
          <dt className="text-[13px] text-subtle">E-mail de acesso atual</dt>
          <dd className="font-medium wrap-anywhere">{member.email}</dd>
          {member.pendingEmail && (
            <dd className="text-[13px] wrap-anywhere text-warning-soft-text">
              E-mail novo aguardando confirmação: {member.pendingEmail}
            </dd>
          )}
        </dl>
        <TextField
          control={form.control}
          name="newEmail"
          type="email"
          label="E-mail novo"
          autoComplete="off"
        />
        <ProofFields
          control={form.control}
          example="Exemplo: perdeu o acesso ao e-mail antigo e pediu a troca por chamado."
        >
          <Notice>
            O login só passa para o e-mail novo depois que a pessoa abrir o link
            enviado a ele e confirmar. O link vale 24 horas. A troca vai para a
            auditoria da clínica e da plataforma, e a pessoa recebe um aviso.
          </Notice>
        </ProofFields>
      </Form>
    </Modal>
  );
}

const twoFactorSchema = z.object(proofFields);

/** O 2FA de quem perdeu o celular e os códigos de recuperação. */
export function MemberTwoFactorDialog({
  open,
  onClose,
  clinic,
  member,
}: MemberDialogProps) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const form = useZodForm(twoFactorSchema, NO_PROOF);
  const { isDirty, isSubmitting } = form.formState;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Desligar o 2FA de ${member.name}`}
      width={600}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button
            type="submit"
            form={id}
            variant="danger"
            loading={isSubmitting}
            loadingText="Desligando..."
          >
            Desligar o 2FA
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async ({ identity, reason, password }) => {
          try {
            await run(() =>
              clinicsApi.disableTwoFactor(clinic.id, member.id, {
                identity: identity as IdentityProof,
                reason,
                password,
              }),
            );
            onClose();
            notify.success(
              `2FA de ${member.name} desligado. A pessoa recebeu um aviso de segurança.`,
            );
          } catch (error) {
            setPasswordError(form, error);
          }
        }}
      >
        <Notice tone="warning">
          Use só em suporte, depois de confirmar a identidade da pessoa. É para
          quem perdeu o celular e os códigos de recuperação.
        </Notice>
        <ProofFields
          control={form.control}
          example="Exemplo: trocou de celular e perdeu os códigos de recuperação."
        >
          <EffectList
            title="Ao desligar"
            effects={[
              'A pessoa entra só com a senha e pode ligar o 2FA de novo em Meu perfil.',
              `${member.name} recebe um aviso de segurança por e-mail.`,
              'A ação vai para a auditoria da clínica e da plataforma.',
            ]}
          />
        </ProofFields>
      </Form>
    </Modal>
  );
}

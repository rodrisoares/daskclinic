import { useId } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { PasswordRules } from '@/components/form/password-rules';
import { TextField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { useNotify } from '@/hooks/use-notify';
import { passwordProblem } from '@/lib/forms/new-password';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import type { TeamPerson } from '@/lib/team/people';
import { teamApi } from '@/lib/team/team-api';
import { useTeamAction } from '@/lib/team/use-team';

const schema = z.object({
  tempPassword: z
    .string()
    .refine(
      (password) => !passwordProblem(password),
      'A senha temporária ainda não segue a política.',
    ),
});

/** Outra senha temporária, enquanto a pessoa ainda não criou a dela. */
export function TempPasswordDialog({
  open,
  onClose,
  person,
}: {
  open: boolean;
  onClose: () => void;
  person: TeamPerson;
}) {
  const id = useId();
  const run = useTeamAction();
  const notify = useNotify();
  const form = useZodForm(schema, { tempPassword: '' });
  const { isSubmitting, isDirty } = form.formState;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Definir outra senha para ${person.name}`}
      width={520}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button type="submit" form={id} loading={isSubmitting}>
            Definir outra senha
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        className="gap-2"
        onSubmit={async ({ tempPassword }) => {
          try {
            await run(() => teamApi.setTempPassword(person.id, tempPassword));
            onClose();
            notify.success(
              `Senha temporária trocada. Passe a senha nova para ${person.name}; a troca é obrigatória no primeiro acesso.`,
            );
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        <TextField
          control={form.control}
          name="tempPassword"
          label="Senha temporária"
          autoComplete="off"
          hint="No primeiro acesso, a troca é obrigatória. Até trocar, a pessoa não consegue fazer mais nada."
        />
        <PasswordRules password={form.watch('tempPassword')} />
      </Form>
    </Modal>
  );
}

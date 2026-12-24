import { useState } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { WriteButton } from '@/components/subscription/write-button';
import { StatusTag } from '@/components/ui/status-tag';
import { useConfirm } from '@/hooks/use-confirm';
import { useNotify } from '@/hooks/use-notify';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ownershipApi } from '@/lib/ownership/ownership-api';
import type { OwnershipRequest } from '@/lib/ownership/ownership-api';
import { useOwnershipAction } from '@/lib/ownership/use-ownership';
import { ofClinic } from '@/lib/session/person';
import { useReadOnly } from '@/lib/subscription/read-only';
import { StageCard } from './ownership-parts';

const schema = z.object({
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

/** O pedido, para quem o recebeu: aceitar com a senha ou recusar. */
export function ReceivedRequest({
  request,
  clinicName,
}: {
  request: OwnershipRequest;
  clinicName: string;
}) {
  const run = useOwnershipAction();
  const notify = useNotify();
  const { isReadOnly, isSupport } = useReadOnly();
  const { confirm, confirmation } = useConfirm();
  const [declining, setDeclining] = useState(false);
  const form = useZodForm(schema, { password: '' });
  const { isSubmitting } = form.formState;

  const decline = async () => {
    const sure = await confirm({
      title: 'Recusar a titularidade?',
      description: `${request.name} continua titular e recebe um aviso.`,
      confirmLabel: 'Recusar',
      danger: true,
    });
    if (!sure) return;
    setDeclining(true);
    try {
      await run(() => ownershipApi.decline(request.id));
      notify.success(`Titularidade recusada. ${request.name} recebe um aviso.`);
    } catch (error) {
      notify.apiError(error);
    } finally {
      setDeclining(false);
    }
  };

  return (
    <StageCard
      title={`${request.name} quer passar a titularidade para você`}
      tag={<StatusTag tone="warning">Pedido aberto</StatusTag>}
      tone="waiting"
    >
      <p className="text-sm leading-[1.45] text-label">
        Ao aceitar, você passa a cuidar do plano e dos donos.
      </p>
      <Form
        form={form}
        className="gap-3.5"
        onSubmit={async ({ password }) => {
          if (declining) return;
          try {
            await run(() => ownershipApi.accept(request.id, password));
            notify.success(
              `Pronto: agora você é titular ${ofClinic(clinicName)}.`,
            );
          } catch (error) {
            setPasswordError(form, error);
          }
        }}
      >
        <fieldset disabled={isReadOnly || isSupport} className="min-w-0">
          <PasswordField
            control={form.control}
            name="password"
            label="Sua senha"
            autoComplete="current-password"
            className="md:max-w-[360px]"
          />
        </fieldset>
        <div className="flex flex-wrap gap-2.5 max-md:[&>button]:h-12 max-md:[&>button]:flex-1">
          <WriteButton
            closedInSupport
            type="submit"
            loading={isSubmitting}
            disabled={declining}
          >
            Aceitar a titularidade
          </WriteButton>
          <WriteButton
            closedInSupport
            variant="secondary"
            className="text-error-text"
            loading={declining}
            disabled={isSubmitting}
            onClick={() => void decline()}
          >
            Recusar
          </WriteButton>
        </div>
      </Form>
      {confirmation}
    </StageCard>
  );
}

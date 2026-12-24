import { useId, useState } from 'react';
import { z } from 'zod';
import { RadioField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { PasswordField, TextareaField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { StepList } from '@/components/ui/step-list';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { optionalText, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import {
  aClinic,
  BLOCK_KINDS,
  holderSubject,
} from '@/lib/platform/clinic-texts';
import { clinicsApi, MAX_REASON } from '@/lib/platform/clinics-api';
import type { BlockKind, ClinicDetail } from '@/lib/platform/clinics-api';
import { useClinicAction } from '@/lib/platform/use-platform';
import { EffectList } from './platform-parts';

export interface ClinicDialogProps {
  open: boolean;
  onClose: () => void;
  clinic: ClinicDetail;
}

const KINDS = Object.entries(BLOCK_KINDS).map(([value, { label, detail }]) => ({
  value,
  label,
  detail,
}));

const reasonSchema = z.object({
  kind: z.string().min(1, 'Escolha o motivo do bloqueio.'),
  reason: requiredText(
    'Explique o que aconteceu. O texto vai no e-mail para quem é titular.',
    MAX_REASON,
  ),
  password: z.string(),
});
const passwordSchema = reasonSchema.extend({
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

/** O bloqueio, em duas etapas: o motivo e a senha. */
export function BlockDialog({ open, onClose, clinic }: ClinicDialogProps) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const [step, setStep] = useState(0);
  const form = useZodForm(step === 0 ? reasonSchema : passwordSchema, {
    kind: '',
    reason: '',
    password: '',
  });
  const { isDirty, isSubmitting } = form.formState;
  const { name, holder } = clinic;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Bloquear ${aClinic(name)}`}
      width={600}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          {step === 0 ? (
            <ModalCancel />
          ) : (
            <Button
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => setStep(0)}
            >
              Voltar
            </Button>
          )}
          <Button
            // Sem a `key`, o botão de continuar viraria o de bloquear no mesmo clique.
            key={step}
            type="submit"
            form={id}
            variant={step === 0 ? 'primary' : 'danger'}
            loading={step === 1 && isSubmitting}
            loadingText="Bloqueando..."
          >
            {step === 0 ? 'Continuar' : 'Bloquear a clínica'}
          </Button>
        </>
      }
    >
      <StepList
        label="Etapas do bloqueio"
        steps={['Motivo', 'Confirmar com a senha']}
        current={step}
      />
      <Form
        id={id}
        form={form}
        onSubmit={async ({ kind, reason, password }) => {
          if (step === 0) {
            setStep(1);
            return;
          }
          try {
            await run(() =>
              clinicsApi.block(clinic.id, {
                kind: kind as BlockKind,
                reason,
                password,
              }),
            );
            onClose();
            notify.success(
              `${name}: clínica bloqueada. ${holder ? 'O e-mail com o motivo foi para quem é titular.' : 'Ninguém entra até o desbloqueio.'}`,
            );
          } catch (error) {
            // O campo recusado está na etapa de antes.
            const fields = error instanceof ApiError ? error.fields : {};
            if (fields.kind || fields.reason) setStep(0);
            setPasswordError(form, error);
          }
        }}
      >
        {step === 0 ? (
          <>
            <Notice tone="warning">
              O bloqueio é total e serve só para fraude, abuso ou ordem
              judicial. Para falta de pagamento, a clínica já vai sozinha para
              somente leitura.
            </Notice>
            <RadioField
              control={form.control}
              name="kind"
              label="Por que bloquear"
              options={KINDS}
            />
            <TextareaField
              control={form.control}
              name="reason"
              label="Explique o que aconteceu"
              hint={
                holder
                  ? `Vai no e-mail para quem é titular, ${holder.name}, e fica na auditoria da plataforma.`
                  : 'Fica na auditoria da plataforma.'
              }
            />
          </>
        ) : (
          <>
            <EffectList
              title="Ao bloquear"
              effects={[
                'Ninguém da equipe entra: depois do login aparece "Clínica bloqueada", com o botão para abrir chamado.',
                'O link público sai do ar.',
                ...(holder
                  ? [
                      `${holderSubject(holder.name)} recebe um e-mail com o motivo.`,
                    ]
                  : []),
                'Nada é apagado. Ao desbloquear, a clínica volta à situação de antes.',
              ]}
            />
            <PasswordField
              control={form.control}
              name="password"
              label="Sua senha, para confirmar"
              autoComplete="current-password"
            />
          </>
        )}
      </Form>
    </Modal>
  );
}

const noteSchema = z.object({ note: optionalText(MAX_REASON) });

export function UnblockDialog({ open, onClose, clinic }: ClinicDialogProps) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const form = useZodForm(noteSchema, { note: '' });
  const { isDirty, isSubmitting } = form.formState;
  const { name, holder } = clinic;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Desbloquear ${aClinic(name)}`}
      width={580}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting}>Manter bloqueada</ModalCancel>
          <Button
            type="submit"
            form={id}
            loading={isSubmitting}
            loadingText="Desbloqueando..."
          >
            Desbloquear
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async ({ note }) => {
          try {
            await run(() => clinicsApi.unblock(clinic.id, note || undefined));
            onClose();
            notify.success(
              `${name}: clínica desbloqueada. A equipe já pode entrar.`,
            );
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        <EffectList
          title="Ao desbloquear"
          effects={[
            'A clínica volta à situação de antes do bloqueio.',
            'A equipe volta a entrar e o link público volta ao ar.',
            ...(holder
              ? [`${holderSubject(holder.name)} recebe um e-mail.`]
              : []),
          ]}
        />
        <TextareaField
          control={form.control}
          name="note"
          label="Observação, para a auditoria"
          optional
        />
      </Form>
    </Modal>
  );
}

import { useId } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { NumberStepperField } from '@/components/form/number-stepper-field';
import { TextareaField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { useNotify } from '@/hooks/use-notify';
import { formatMoney } from '@/lib/format/format';
import { requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { seatsText, MAX_SEATS } from '@/lib/plan/plan-prices';
import { holderSubject, isBeforePaying } from '@/lib/platform/clinic-texts';
import { clinicsApi, MAX_REASON } from '@/lib/platform/clinics-api';
import { useClinicAction } from '@/lib/platform/use-platform';
import { joinNames, ofClinic } from '@/lib/session/person';
import type { ClinicDialogProps } from './block-dialogs';
import { EffectList } from './platform-parts';

/** "1 vaga está em uso", "4 vagas estão em uso". */
const inUse = (used: number) =>
  `${seatsText(used)} ${used === 1 ? 'está' : 'estão'} em uso`;

const schemaOf = (current: number, used: number) =>
  z.object({
    seats: z.string().superRefine((text, context) => {
      const seats = Number(text);
      const message =
        text === '' || seats < 1
          ? 'Informe quantas vagas: no mínimo 1.'
          : seats > MAX_SEATS
            ? `O máximo é ${MAX_SEATS} vagas.`
            : seats < used
              ? `${inUse(used)}. A clínica precisa desativar alguém ou cancelar um convite antes.`
              : seats === current
                ? `Escolha uma quantidade diferente de ${current}.`
                : '';
      if (message) context.addIssue({ code: 'custom', message });
    }),
    reason: requiredText(
      'Escreva o motivo. Ele fica na auditoria da plataforma.',
      MAX_REASON,
    ),
  });

/** As vagas de uma clínica, mudadas pela equipe, com a prévia do valor. */
export function ChangeSeatsDialog({
  open,
  onClose,
  clinic,
}: ClinicDialogProps) {
  const id = useId();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const { name, holder, seats: current, usedSeats, seatHolders } = clinic;
  const { baseCents, seatCents } = clinic;
  const schema = schemaOf(current, usedSeats);
  const form = useZodForm(schema, { seats: String(current), reason: '' });
  const { isDirty, isSubmitting, isSubmitted } = form.formState;
  const text = form.watch('seats');
  const problem = schema.shape.seats.safeParse(text).error?.issues[0].message;
  const seats = Number(text);
  const priceOf = (count: number) =>
    baseCents === null || seatCents === null
      ? null
      : baseCents + seatCents * (count - 1);
  const before = priceOf(current);
  const after = problem ? null : priceOf(seats);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Mudar as vagas ${ofClinic(name)}`}
      subtitle={`Hoje: ${usedSeats} de ${seatsText(current)} em uso`}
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
            loadingText="Mudando..."
          >
            {problem ? 'Mudar vagas' : `Mudar para ${seatsText(seats)}`}
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async (values) => {
          const next = Number(values.seats);
          try {
            await run(() =>
              clinicsApi.changeSeats(clinic.id, {
                seats: next,
                currentSeats: current,
                reason: values.reason,
              }),
            );
            onClose();
            notify.success(
              `${name} agora tem ${seatsText(next)}.${holder ? ' Quem é titular recebeu um aviso.' : ''}`,
            );
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        {seatHolders.length > 0 && (
          <p className="text-sm leading-normal wrap-anywhere text-label">
            Ocupam vaga:{' '}
            {joinNames(
              seatHolders.map(({ name: who, kind }) =>
                kind === 'invite' ? `${who} (convite pendente)` : who,
              ),
            )}
            .
          </p>
        )}
        <NumberStepperField
          control={form.control}
          name="seats"
          label="Vagas"
          min={Math.max(1, usedSeats)}
          max={MAX_SEATS}
          unit={(value) => (value === 1 ? 'vaga' : 'vagas')}
          labels={{
            group: 'Quantidade de vagas',
            less: 'Uma vaga a menos',
            more: 'Uma vaga a mais',
          }}
          invalidMessage={problem ?? ''}
          hint="Mínimo 1. Não pode ficar abaixo das vagas em uso."
        />
        {isSubmitted && seats === current && (
          <p role="alert" className="text-[13px] text-error-text">
            {problem}
          </p>
        )}
        {before !== null && after !== null && seats !== current && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-info-soft-border bg-info-soft px-3.5 py-3 text-sm">
            <span className="text-[13px] text-subtle">
              Valor por mês{isBeforePaying(clinic) && ', ao assinar'}
            </span>
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {formatMoney(before)}
              <Icon name="arrowRight" size={16} className="text-subtle" />
              <span className="sr-only">passa para</span>
              {formatMoney(after)}
            </span>
          </div>
        )}
        <TextareaField
          control={form.control}
          name="reason"
          label="Motivo"
          hint="Vaga de cortesia não se dá aqui: use o desconto da clínica."
        />
        <EffectList
          title="Ao confirmar"
          effects={[
            ...(holder
              ? [
                  `${holderSubject(holder.name)} recebe um aviso no sino e por e-mail.`,
                ]
              : []),
            'Fica na auditoria da plataforma, com o motivo.',
          ]}
        />
      </Form>
    </Modal>
  );
}

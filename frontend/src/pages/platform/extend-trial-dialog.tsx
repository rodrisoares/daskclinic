import { useId } from 'react';
import { z } from 'zod';
import { RadioField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { TextareaField, TextField } from '@/components/form/text-fields';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { formatDate } from '@/lib/format/format';
import { requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { holderSubject } from '@/lib/platform/clinic-texts';
import { clinicsApi, MAX_REASON } from '@/lib/platform/clinics-api';
import { EXTENSION_DAYS, trialWindow } from '@/lib/platform/trial-extension';
import type { TrialWindow } from '@/lib/platform/trial-extension';
import { useClinicAction } from '@/lib/platform/use-platform';
import type { ClinicDialogProps } from './block-dialogs';
import { EffectList } from './platform-parts';

const dayMonth = (day: string) => formatDate(day).slice(0, 5);

const schemaOf = ({ min, max }: TrialWindow) =>
  z
    .object({
      choice: z.string(),
      until: z.string(),
      reason: requiredText(
        'Escreva o motivo. Ele fica na auditoria.',
        MAX_REASON,
      ),
    })
    .superRefine(({ choice, until }, context) => {
      if (choice !== 'date' || (until >= min && until <= max)) return;
      context.addIssue({
        code: 'custom',
        path: ['until'],
        message: until
          ? `Escolha uma data de ${formatDate(min)} a ${formatDate(max)}.`
          : 'Escolha a data.',
      });
    });

/** Mais dias de teste, por uma opção pronta ou até uma data. */
export function ExtendTrialDialog({
  open,
  onClose,
  clinic,
}: ClinicDialogProps) {
  const id = useId();
  const now = useNow();
  const run = useClinicAction(clinic.id);
  const notify = useNotify();
  const range = trialWindow(clinic, now);
  const form = useZodForm(schemaOf(range), {
    choice: '7',
    until: '',
    reason: '',
  });
  const { isDirty, isSubmitting } = form.formState;
  const [choice, until] = form.watch(['choice', 'until']);
  const isDate = choice === 'date';
  const end = isDate ? until : range.endAfter(Number(choice));
  const isValid = end >= range.min && (!isDate || end <= range.max);
  const { name, holder, situation } = clinic;
  const effects = [
    ...(isValid
      ? [`O teste passa a terminar em ${formatDate(end)}, às 23:59.`]
      : []),
    ...(situation === 'READ_ONLY'
      ? ['A clínica sai de somente leitura e o teste reabre na hora.']
      : []),
    ...(holder
      ? [
          `${holderSubject(holder.name)} recebe um e-mail e um aviso no sino com a data nova.`,
        ]
      : []),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Estender o teste"
      subtitle={`${name} · ${range.currentEnd ? `em teste até ${formatDate(range.currentEnd)}` : 'o teste já terminou'}`}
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
            loadingText="Estendendo..."
          >
            {isValid ? `Estender até ${dayMonth(end)}` : 'Estender o teste'}
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        onSubmit={async (values) => {
          const { reason } = values;
          try {
            const next = await run(() =>
              clinicsApi.extendTrial(
                clinic.id,
                values.choice === 'date'
                  ? { until: values.until, reason }
                  : { days: Number(values.choice) as 3 | 7 | 14, reason },
              ),
            );
            onClose();
            const { currentEnd } = trialWindow(next, now);
            notify.success(
              `Teste de ${name} estendido${currentEnd ? ` até ${formatDate(currentEnd)}` : ''}.`,
            );
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        <RadioField
          control={form.control}
          name="choice"
          label="Por quanto tempo"
          options={[
            ...EXTENSION_DAYS.map((days) => ({
              value: String(days),
              label: `+${days} dias`,
              detail: `Até ${dayMonth(range.endAfter(days))}`,
            })),
            {
              value: 'date',
              label: 'Até uma data',
              detail: 'Escolha no calendário',
              disabled: range.min > range.max,
            },
          ]}
        />
        {isDate && (
          <TextField
            control={form.control}
            name="until"
            type="date"
            label="Último dia do teste"
            min={range.min}
            max={range.max}
            hint={`Até ${formatDate(range.max)}, 90 dias a partir de hoje.`}
          />
        )}
        <TextareaField
          control={form.control}
          name="reason"
          label="Motivo"
          hint="Fica na auditoria. Quem é titular não vê o motivo."
        />
        <EffectList title="Ao estender" effects={effects} />
      </Form>
    </Modal>
  );
}

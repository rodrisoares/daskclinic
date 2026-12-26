import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { FieldError } from '@/components/form/field';
import { Form } from '@/components/form/form';
import { MaskedField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { SoonTag } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { useNow } from '@/hooks/use-now';
import { useStepFocus } from '@/hooks/use-step-focus';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePatientAccess } from '@/lib/patients/patient-access';
import {
  EMPTY_PATIENT,
  isMinorAge,
  patientSchema,
  SECTIONS,
} from '@/lib/patients/patient-form';
import type { PatientValues } from '@/lib/patients/patient-form';
import {
  ageText,
  allergiesText,
  ALLERGY_LABELS,
  CONTRAINDICATION_LABELS,
  HIDDEN_HEALTH,
  missingText,
  NO_PROMOTIONS,
  ORIGIN_LABELS,
  RELATIONSHIP_LABELS,
} from '@/lib/patients/patient-texts';
import { patientsApi } from '@/lib/patients/patients-api';
import type {
  NewPatient,
  PatientFields,
  PatientView,
  TagWithCount,
} from '@/lib/patients/patients-api';
import { useOwners, useTypedAge } from '@/lib/patients/use-patient-form';
import type { PatientForm } from '@/lib/patients/use-patient-form';
import { usePatientActions } from '@/lib/patients/use-patients';
import { clinicDay } from '@/lib/platform/platform-days';
import { firstNameOf } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { PhoneOwnersNote } from './patient-notes';
import {
  ContactSection,
  HealthSection,
  IdentificationSection,
  OriginFields,
} from './patient-sections';

type Mode = 'QUICK' | 'FULL';

const MODES = [
  { value: 'QUICK', label: 'Rápido' },
  { value: 'FULL', label: 'Completo' },
] as const satisfies readonly { value: Mode; label: string }[];

const STEPS = [...SECTIONS.map(({ label }) => label), 'Revisar'];
const REVIEW = SECTIONS.length;

/** As 4 etapas do cadastro completo. Voltar a uma feita é livre. */
function Steps({
  current,
  onGo,
}: {
  current: number;
  onGo: (step: number) => void;
}) {
  return (
    <ol
      aria-label="Etapas do cadastro"
      className="grid grid-cols-2 gap-1.5 border-b border-overlay-divider pb-3.5 sm:grid-cols-4"
    >
      {STEPS.map((label, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <li key={label} className="flex min-w-0">
            <button
              type="button"
              aria-current={isCurrent ? 'step' : undefined}
              // Só a próxima: as seguintes dependem do que ela tiver.
              disabled={index > current + 1}
              onClick={() => onGo(index)}
              className={cn(
                'flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] font-medium disabled:cursor-not-allowed',
                isCurrent
                  ? 'bg-surface-active text-info-text'
                  : isDone
                    ? 'text-foreground'
                    : 'text-subtle',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-6 flex-none items-center justify-center rounded-full text-xs font-bold',
                  isCurrent
                    ? 'bg-brand text-brand-foreground'
                    : isDone
                      ? 'bg-tag-success-bg text-tag-success-text'
                      : 'bg-tag-neutral-bg text-tag-neutral-text',
                )}
              >
                {isDone ? (
                  <Icon name="check" size={13} strokeWidth={3} />
                ) : (
                  index + 1
                )}
              </span>
              <span className="min-w-0">
                {label}
                {isDone && <span className="sr-only">, feita</span>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

type Row = [label: string, value: string, tone?: 'warning' | 'danger'];

function ReviewBlock({
  title,
  rows,
  tone = 'plain',
  onEdit,
}: {
  title: string;
  rows: Row[];
  tone?: 'plain' | 'info' | 'danger';
  onEdit: () => void;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-xl border p-3.5',
        {
          plain: 'border-surface-border',
          info: 'border-brand bg-info-soft',
          danger: 'border-error bg-error-soft',
        }[tone],
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-bold">
          {title}
        </h2>
        <Button
          variant="link"
          size="sm"
          className="-my-1.5 max-md:h-11"
          onClick={onEdit}
        >
          Editar<span className="sr-only"> {title}</span>
        </Button>
      </div>
      <dl className="flex flex-col gap-2 text-[13px]">
        {rows.map(([label, value, color]) => (
          <div key={label} className="flex justify-between gap-2.5">
            <dt className="flex-none text-subtle">{label}</dt>
            <dd
              className={cn(
                'min-w-0 text-right font-medium wrap-anywhere',
                color === 'warning' && 'text-tag-warning-text',
                color === 'danger' && 'text-error-soft-text',
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const UNKNOWN = 'não informado';

function Review({
  values,
  age,
  tags,
  isHealthHidden,
  onEdit,
}: {
  values: PatientValues;
  age: number | null;
  tags: readonly TagWithCount[];
  isHealthHidden: boolean;
  onEdit: (step: number) => void;
}) {
  const { guardian, allergies, contraindications, origin } = values;
  const isMinor = isMinorAge(age);
  const orUnknown = (label: string, value: string): Row => [
    label,
    value || UNKNOWN,
    value ? undefined : 'warning',
  ];
  const allergic = allergiesText({
    allergies,
    otherAllergies: values.otherAllergies.trim() || null,
  });
  const referrer = values.isOtherReferrer
    ? values.referredByName.trim()
    : values.referrer?.name;
  const chosenTags = [
    ...tags
      .filter(({ id }) => values.tagIds.includes(id))
      .map(({ name }) => name),
    ...(values.noPromotions ? [NO_PROMOTIONS] : []),
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <ReviewBlock
        title="Identificação"
        onEdit={() => onEdit(0)}
        rows={[
          ['Nome', values.name.trim()],
          [
            'Celular',
            values.phone || 'não informado (contato pelo responsável)',
          ],
          orUnknown('CPF', values.cpf),
          orUnknown(
            'Nascimento',
            values.birthDate &&
              `${values.birthDate}${age === null ? '' : ` · ${ageText(age)}`}`,
          ),
        ]}
      />
      {isMinor && (
        <ReviewBlock
          title="Responsável legal · assina os termos"
          tone="info"
          onEdit={() => onEdit(0)}
          rows={[
            [
              'Nome',
              guardian.relationship
                ? `${guardian.name.trim()} (${RELATIONSHIP_LABELS[guardian.relationship].toLowerCase()})`
                : guardian.name.trim(),
            ],
            ['CPF', guardian.cpf],
            ['Celular', guardian.phone],
          ]}
        />
      )}
      <ReviewBlock
        title="Saúde"
        tone={allergic ? 'danger' : 'plain'}
        onEdit={() => onEdit(1)}
        rows={
          isHealthHidden
            ? [['Saúde', HIDDEN_HEALTH]]
            : [
                allergic
                  ? ['Alergias', allergic, 'danger']
                  : allergies.length > 0
                    ? ['Alergias', ALLERGY_LABELS.NONE_KNOWN]
                    : ['Alergias', 'Não informado', 'warning'],
                [
                  'Contraindicações',
                  contraindications
                    .map((item) => CONTRAINDICATION_LABELS[item])
                    .join(', ') || 'Nenhuma marcada',
                ],
              ]
        }
      />
      <ReviewBlock
        title="Contato e origem"
        onEdit={() => onEdit(2)}
        rows={[
          ['E-mail', values.email.trim() || UNKNOWN],
          [
            'Origem',
            origin
              ? `${ORIGIN_LABELS[origin]}${origin === 'REFERRAL' && referrer ? `: ${referrer}` : ''}`
              : 'não informada',
          ],
          ['Etiquetas', chosenTags.join(', ') || 'nenhuma'],
          ['Promoções', values.noPromotions ? 'não quer receber' : 'recebe'],
        ]}
      />
    </div>
  );
}

function Done({
  patient,
  mode,
  onClose,
  onAnother,
}: {
  patient: PatientView;
  mode: Mode;
  onClose: () => void;
  onAnother: () => void;
}) {
  const { name, missing, guardian, noPromotions, origin } = patient;
  const text =
    mode === 'QUICK'
      ? [
          'Entrou em "Incompletos" porque faltam CPF e data de nascimento. Dá para completar na chegada.',
          origin && `Origem: ${ORIGIN_LABELS[origin]}.`,
        ]
      : [
          noPromotions && 'Marcado que não quer receber promoções.',
          guardian &&
            `Os termos de ${firstNameOf(name)} serão assinados por ${guardian.name}.`,
          missing.length > 0
            ? `Ficou faltando ${missingText(missing)}, então o cadastro aparece em "Incompletos".`
            : 'Cadastro completo.',
        ];
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-3.5 px-1 py-6 text-center"
    >
      <span
        aria-hidden="true"
        className="flex size-14 items-center justify-center rounded-full bg-tag-success-bg text-tag-success-text"
      >
        <Icon name="check" size={28} strokeWidth={2.4} />
      </span>
      <h2
        tabIndex={-1}
        className="font-heading text-xl font-semibold wrap-anywhere outline-none"
      >
        Cadastro de {name} feito
      </h2>
      <p className="max-w-[460px] text-sm leading-normal wrap-anywhere text-label">
        {text.filter(Boolean).join(' ')}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2 max-md:w-full max-md:flex-col max-md:[&>button]:h-12 max-md:[&>button]:w-full">
        <Button disabled>
          Agendar agora <SoonTag />
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Voltar para Pacientes
        </Button>
        <Button variant="link" className="px-4" onClick={onAnother}>
          Cadastrar outro
        </Button>
      </div>
    </div>
  );
}

/** O que vai para a API. A saúde não vai do acesso de suporte. */
function toNewPatient(
  mode: Mode,
  fields: PatientFields,
  isHealthHidden: boolean,
): NewPatient {
  const { name, phone, origin, referredByPatientId, referredByName } = fields;
  if (mode === 'QUICK') {
    return {
      mode,
      ...{ name, phone, origin, referredByPatientId, referredByName },
    };
  }
  const { allergies, otherAllergies, contraindications, ...rest } = fields;
  return {
    mode,
    ...rest,
    ...(!isHealthHidden && { allergies, otherAllergies, contraindications }),
  };
}

function QuickFields({
  form,
  onSubmit,
}: {
  form: PatientForm;
  onSubmit: (fields: PatientFields) => Promise<void>;
}) {
  const { phoneOwners } = useOwners(form);
  const { isSubmitting } = form.formState;
  return (
    <Form form={form} onSubmit={onSubmit} className="gap-3.5 pb-1">
      <p className="text-sm leading-[1.45] text-label">
        Só nome e celular, para não segurar o atendimento. O resto entra depois,
        e o cadastro fica em &quot;Incompletos&quot; até lá. Antes do primeiro
        atendimento, o sistema pede a data de nascimento e, se for menor de
        idade, os dados do responsável.
      </p>
      <div className="flex flex-wrap items-start gap-3 md:gap-2">
        <TextField
          control={form.control}
          name="name"
          label="Nome e sobrenome"
          autoComplete="off"
          className="flex-[2_1_220px]"
        />
        <MaskedField
          control={form.control}
          name="phone"
          label="Celular com DDD"
          mask="phone"
          className="flex-[1_1_170px]"
        />
        <WriteButton
          type="submit"
          loading={isSubmitting}
          loadingText="Cadastrando..."
          className="max-md:order-last max-md:h-12 max-md:w-full md:mt-[26px]"
        >
          Cadastrar
        </WriteButton>
      </div>
      {phoneOwners.length > 0 && (
        <PhoneOwnersNote owners={phoneOwners} mode="quick" />
      )}
      <OriginFields form={form} optional />
    </Form>
  );
}

/** A janela Novo paciente: o cadastro rápido, ou o completo em 4 etapas. */
export function NewPatientDialog({
  open,
  onClose,
  tags,
  timeZone,
}: {
  open: boolean;
  onClose: () => void;
  tags: readonly TagWithCount[];
  timeZone: string;
}) {
  const formId = useId();
  const { isSupport } = usePatientAccess();
  const { run } = usePatientActions();
  const today = clinicDay(useNow(), timeZone);
  const [mode, setMode] = useState<Mode>('QUICK');
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<PatientView | null>(null);
  const schema = useMemo(
    () => patientSchema({ today, isQuick: mode === 'QUICK' }),
    [today, mode],
  );
  const form = useZodForm<PatientValues, PatientFields>(schema, EMPTY_PATIENT);
  const { isDirty, isSubmitting } = form.formState;
  const owners = useOwners(form);
  const age = useTypedAge(form, today);
  const values = useWatch({ control: form.control }) as PatientValues;
  const area = useStepFocus(step);

  // O "Continuar" não envia o formulário, então o aviso de um campo não sairia
  // sozinho quando ele fica certo.
  useEffect(() => {
    const watching = form.watch((_values, { name }) => {
      if (name && form.getFieldState(name).invalid) void form.trigger(name);
    });
    return () => watching.unsubscribe();
  }, [form]);

  // O botão clicado some com o cadastro feito, e o foco iria com ele.
  const body = useRef<HTMLDivElement>(null);
  const wasCreated = useRef(false);
  useEffect(() => {
    const isCreated = created !== null;
    if (wasCreated.current === isCreated) return;
    wasCreated.current = isCreated;
    body.current
      ?.querySelector<HTMLElement>(isCreated ? 'h2' : 'input')
      ?.focus();
  }, [created]);

  const save = async (fields: PatientFields) => {
    try {
      setCreated(
        await run(() =>
          patientsApi.create(toNewPatient(mode, fields, isSupport)),
        ),
      );
    } catch (error) {
      setFormApiError(form, error);
      const wrong = SECTIONS.findIndex(({ fields: names }) =>
        names.some((name) => form.getFieldState(name).invalid),
      );
      if (mode === 'FULL' && wrong >= 0) setStep(wrong);
    }
  };

  /** Só sai de uma etapa com ela certa. Voltar é sempre livre. */
  const go = async (next: number) => {
    if (next <= step) {
      setStep(next);
      return;
    }
    const isRight = await form.trigger([...SECTIONS[step].fields], {
      shouldFocus: true,
    });
    if (!isRight) return;
    if (step === 0 && owners.cpfOwner) {
      form.setError(
        'cpf',
        { type: 'api', message: 'CPF já cadastrado.' },
        { shouldFocus: true },
      );
      return;
    }
    setStep(next);
  };

  const again = () => {
    form.reset(EMPTY_PATIENT);
    setCreated(null);
    setStep(0);
  };

  const isFull = mode === 'FULL' && !created;
  const isLast = step === REVIEW;
  const footText = isLast
    ? 'Confira antes de cadastrar.'
    : step > 0
      ? 'Pode pular e preencher depois.'
      : isMinorAge(age)
        ? 'Para menor de idade, nome e responsável são obrigatórios; o celular próprio é opcional.'
        : 'Só nome e celular são obrigatórios.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Novo paciente"
      width={780}
      dirty={isDirty && !created}
      busy={isSubmitting}
      titleAside={
        !created && (
          <Segmented
            label="Tipo de cadastro"
            size="sm"
            options={MODES}
            value={mode}
            disabled={isSubmitting}
            onChange={(next) => {
              form.clearErrors();
              setMode(next);
              setStep(0);
            }}
          />
        )
      }
      footer={
        isFull && (
          <>
            <span className="mr-auto min-w-0 self-center text-xs leading-[1.45] text-subtle max-md:basis-full md:max-w-[440px]">
              {footText}
            </span>
            {step > 0 && (
              <Button
                variant="secondary"
                disabled={isSubmitting}
                onClick={() => setStep(step - 1)}
              >
                Voltar
              </Button>
            )}
            {isLast ? (
              <WriteButton
                key="save"
                type="submit"
                form={formId}
                loading={isSubmitting}
                loadingText="Cadastrando..."
              >
                Cadastrar paciente
              </WriteButton>
            ) : (
              <Button key={step} type="submit" form={formId}>
                Continuar
              </Button>
            )}
          </>
        )
      }
    >
      <div ref={body} className="contents">
        {created ? (
          <Done
            patient={created}
            mode={mode}
            onClose={onClose}
            onAnother={again}
          />
        ) : mode === 'QUICK' ? (
          <QuickFields form={form} onSubmit={save} />
        ) : (
          <section
            ref={area}
            className="flex min-w-0 flex-col gap-4"
            // O "Continuar" e o Enter num campo conferem só esta etapa.
            onSubmitCapture={(event) => {
              if (isLast) return;
              event.preventDefault();
              event.stopPropagation();
              void go(step + 1);
            }}
          >
            <Steps current={step} onGo={(next) => void go(next)} />
            <Form id={formId} form={form} onSubmit={save}>
              <h2 className="sr-only">{STEPS[step]}</h2>
              {step === 0 && (
                <IdentificationSection {...{ form, today, owners }} />
              )}
              {step === 1 && <HealthSection form={form} hidden={isSupport} />}
              {step === 2 && <ContactSection {...{ form, tags, timeZone }} />}
              {isLast && (
                <Review
                  {...{ values, age, tags }}
                  isHealthHidden={isSupport}
                  onEdit={setStep}
                />
              )}
              {isLast && form.formState.isSubmitted && (
                <FieldError
                  id={`${formId}-problem`}
                  message={
                    Object.keys(form.formState.errors).some(
                      (key) => key !== 'root',
                    )
                      ? 'Não foi salvo. Corrija os campos com aviso.'
                      : undefined
                  }
                />
              )}
            </Form>
          </section>
        )}
      </div>
    </Modal>
  );
}

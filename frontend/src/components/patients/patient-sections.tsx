import { useEffect, useState } from 'react';
import { useController, useWatch } from 'react-hook-form';
import { CheckboxField, SelectField } from '@/components/form/choice-fields';
import {
  MaskedField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { formatDateTime } from '@/lib/format/format';
import { applyMask } from '@/lib/format/masks';
import {
  ADULT_AGE,
  isGuardianEmpty,
  isMinorAge,
  linkedGuardian,
} from '@/lib/patients/patient-form';
import {
  ageText,
  ALLERGY_LABELS,
  CHOSEN_ORIGINS,
  CONTRAINDICATION_LABELS,
  HIDDEN_HEALTH,
  ORIGIN_LABELS,
  RELATIONSHIP_LABELS,
  SEX_LABELS,
} from '@/lib/patients/patient-texts';
import type {
  Allergy,
  Contraindication,
  PatientSuggestion,
  PatientView,
  TagWithCount,
} from '@/lib/patients/patients-api';
import { useTypedAge } from '@/lib/patients/use-patient-form';
import type { PatientForm, useOwners } from '@/lib/patients/use-patient-form';
import { firstNameOf } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { ChoiceChip, ChoiceGroup } from './choice-chips';
import { CpfOwnerNote, PhoneOwnersNote } from './patient-notes';
import { PatientSearch } from './patient-search';
import { TagPicker } from './tag-picker';

const optionsOf = <Value extends string>(labels: Record<Value, string>) =>
  (Object.entries(labels) as [Value, string][]).map(([value, label]) => ({
    value,
    label,
  }));

const SEXES = optionsOf(SEX_LABELS);
const RELATIONSHIPS = optionsOf(RELATIONSHIP_LABELS);
const GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3';
const SEARCH_PLACEHOLDER = 'Nome, CPF ou celular';

const MissingTag = () => (
  <StatusTag tone="warning" className="px-2 py-px">
    Falta preencher
  </StatusTag>
);

function GuardianFields({
  form,
  age,
  isMissing,
  exceptId,
}: {
  form: PatientForm;
  age: number;
  /** O cadastro está incompleto por causa dele. */
  isMissing: boolean;
  exceptId?: string;
}) {
  const [name, guardian] = useWatch({
    control: form.control,
    name: ['name', 'guardian'],
  });
  const [isSearching, setSearching] = useState(false);
  const link = linkedGuardian(guardian);
  const first = name.trim() ? firstNameOf(name) : 'A pessoa';

  const pick = ({ id, name: full, cpf, contactPhone }: PatientSuggestion) => {
    const options = { shouldDirty: true, shouldTouch: true };
    form.setValue('guardian.name', full, options);
    form.setValue('guardian.cpf', cpf ? applyMask('cpf', cpf) : '', options);
    form.setValue(
      'guardian.phone',
      contactPhone ? applyMask('phone', contactPhone) : '',
      options,
    );
    form.setValue(
      'guardian.link',
      { id, name: full, cpf, phone: contactPhone },
      options,
    );
    setSearching(false);
    form.clearErrors('guardian');
    form.setFocus('guardian.relationship');
  };

  return (
    <fieldset className="flex min-w-0 flex-col gap-3 rounded-[14px] border-[1.5px] border-brand bg-info-soft px-4 pt-2 pb-4">
      <legend className="px-1.5 text-sm font-bold text-info-text">
        Responsável legal {isMissing && <MissingTag />}
      </legend>
      <div className="flex flex-wrap items-center gap-2.5">
        <p className="flex-[1_1_300px] text-[13px] leading-[1.45] text-label">
          {first} tem {ageText(age)}. Os dados do responsável são obrigatórios:
          é ele quem assina os termos, e o celular dele é o contato (o próprio
          fica opcional). Pode ser alguém que já é paciente. Aos {ADULT_AGE}{' '}
          anos, o responsável deixa de ser exigido.
        </p>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={isSearching}
          className="border-brand text-info-text max-md:h-11"
          onClick={() => setSearching(!isSearching)}
        >
          {isSearching ? 'Fechar a busca' : 'Usar quem já é paciente'}
        </Button>
      </div>
      {isSearching && (
        <PatientSearch
          label="Buscar quem já é paciente"
          placeholder={SEARCH_PLACEHOLDER}
          adultsOnly
          exceptId={exceptId}
          onPick={pick}
          autoFocus
        />
      )}
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <TextField
          control={form.control}
          name="guardian.name"
          label="Nome do responsável"
          hint={link ? 'Também é paciente da clínica.' : undefined}
          autoComplete="off"
        />
        <SelectField
          control={form.control}
          name="guardian.relationship"
          label="Parentesco"
          options={RELATIONSHIPS}
        />
        <MaskedField
          control={form.control}
          name="guardian.cpf"
          label="CPF do responsável"
          mask="cpf"
        />
        <MaskedField
          control={form.control}
          name="guardian.phone"
          label="Celular do responsável"
          mask="phone"
        />
      </div>
    </fieldset>
  );
}

/** Nome, celular, CPF, nascimento, sexo e, no menor, o responsável. */
export function IdentificationSection({
  form,
  today,
  owners,
  patient,
}: {
  form: PatientForm;
  today: string;
  owners: ReturnType<typeof useOwners>;
  /** O cadastro que está sendo editado. */
  patient?: PatientView;
}) {
  const [cpf, birthDate, guardian] = useWatch({
    control: form.control,
    name: ['cpf', 'birthDate', 'guardian'],
  });
  const age = useTypedAge(form, today);
  const isIncomplete = (patient?.missing.length ?? 0) > 0;
  const needsCpf = isIncomplete && !cpf;
  const needsBirth = isIncomplete && !birthDate;
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className={cn(GRID, 'items-start')}>
        <TextField
          control={form.control}
          name="name"
          label="Nome completo"
          autoComplete="off"
        />
        <MaskedField
          control={form.control}
          name="phone"
          label="Celular com DDD"
          mask="phone"
        />
        <MaskedField
          control={form.control}
          name="cpf"
          label="CPF"
          mask="cpf"
          optional={!isIncomplete}
          highlight={needsCpf}
          aside={needsCpf && <MissingTag />}
        />
        <MaskedField
          control={form.control}
          name="birthDate"
          label="Data de nascimento"
          mask="date"
          highlight={needsBirth}
          aside={
            needsBirth ? (
              <MissingTag />
            ) : (
              age !== null && (
                <span className="text-subtle">· {ageText(age)}</span>
              )
            )
          }
        />
        <SelectField
          control={form.control}
          name="sex"
          label="Sexo"
          optional
          placeholder="Não informar"
          options={SEXES}
        />
      </div>
      {owners.cpfOwner && <CpfOwnerNote owner={owners.cpfOwner} />}
      {owners.phoneOwners.length > 0 && (
        <PhoneOwnersNote
          owners={owners.phoneOwners}
          mode={patient ? 'edit' : 'full'}
        />
      )}
      {age !== null && isMinorAge(age) && (
        <GuardianFields
          {...{ form, age }}
          isMissing={
            patient !== undefined &&
            patient.guardian === null &&
            isGuardianEmpty(guardian)
          }
          exceptId={patient?.id}
        />
      )}
    </div>
  );
}

const ALLERGIES = optionsOf(ALLERGY_LABELS);
const CONTRAINDICATIONS = optionsOf(CONTRAINDICATION_LABELS);

/** As alergias e as contraindicações. O acesso de suporte não as vê. */
export function HealthSection({
  form,
  hidden,
}: {
  form: PatientForm;
  hidden: boolean;
}) {
  const allergies = useController({ control: form.control, name: 'allergies' });
  const contraindications = useController({
    control: form.control,
    name: 'contraindications',
  });
  if (hidden) return <Notice>{HIDDEN_HEALTH}</Notice>;

  const toggleAllergy = (item: Allergy) => {
    const { value, onChange } = allergies.field;
    if (value.includes(item)) onChange(value.filter((one) => one !== item));
    else if (item === 'NONE_KNOWN') {
      onChange([item]);
      form.setValue('otherAllergies', '', { shouldDirty: true });
    } else onChange([...value.filter((one) => one !== 'NONE_KNOWN'), item]);
  };
  const toggleContraindication = (item: Contraindication) => {
    const { value, onChange } = contraindications.field;
    onChange(
      value.includes(item)
        ? value.filter((one) => one !== item)
        : [...value, item],
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <section className="flex min-w-0 flex-col gap-3 rounded-[14px] border-[1.5px] border-error bg-error-soft p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-error-soft-text">
          <Icon name="alert" size={20} strokeWidth={2.2} />
          <h2 className="text-base font-bold">Alergias</h2>
          <span className="text-xs">
            Aparecem em destaque para toda a equipe
          </span>
        </div>
        <ChoiceGroup label="Alergias" hideLabel>
          {ALLERGIES.map(({ value, label }) => (
            <ChoiceChip
              key={value}
              on={allergies.field.value.includes(value)}
              tone={value === 'NONE_KNOWN' ? 'brand' : 'danger'}
              onClick={() => toggleAllergy(value)}
            >
              {label}
            </ChoiceChip>
          ))}
        </ChoiceGroup>
        <OtherAllergies form={form} />
      </section>
      <section className="flex min-w-0 flex-col gap-3 rounded-[14px] border-[1.5px] border-warning bg-warning-soft p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-warning-soft-text">
          <h2 className="text-base font-bold">Contraindicações</h2>
          <span className="text-xs">
            Conferidas de novo na anamnese de cada procedimento
          </span>
        </div>
        <ChoiceGroup label="Contraindicações" hideLabel>
          {CONTRAINDICATIONS.map(({ value, label }) => (
            <ChoiceChip
              key={value}
              on={contraindications.field.value.includes(value)}
              tone="warning"
              onClick={() => toggleContraindication(value)}
            >
              {label}
            </ChoiceChip>
          ))}
        </ChoiceGroup>
      </section>
    </div>
  );
}

/** Escrever outra alergia desfaz o "Nenhuma conhecida". */
function OtherAllergies({ form }: { form: PatientForm }) {
  const [other, allergies] = useWatch({
    control: form.control,
    name: ['otherAllergies', 'allergies'],
  });
  const contradicts = other.trim() !== '' && allergies.includes('NONE_KNOWN');
  useEffect(() => {
    if (contradicts) form.setValue('allergies', [], { shouldDirty: true });
  }, [contradicts, form]);
  return (
    <TextField
      control={form.control}
      name="otherAllergies"
      label="Outras alergias"
      placeholder="Por exemplo: esparadrapo, níquel"
      autoComplete="off"
    />
  );
}

/** Como a pessoa chegou à clínica e, na indicação, quem indicou. */
export function OriginFields({
  form,
  optional = false,
  exceptId,
}: {
  form: PatientForm;
  optional?: boolean;
  exceptId?: string;
}) {
  const { field } = useController({ control: form.control, name: 'origin' });
  const referrer = useController({ control: form.control, name: 'referrer' });
  const other = useController({
    control: form.control,
    name: 'isOtherReferrer',
  });
  const chosen = referrer.field.value;
  // A que o sistema deu a quem se cadastrou pelo link continua à vista.
  const origins =
    form.formState.defaultValues?.origin === 'ONLINE_BOOKING'
      ? (['ONLINE_BOOKING', ...CHOSEN_ORIGINS] as const)
      : CHOSEN_ORIGINS;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <ChoiceGroup label="Como conheceu a clínica" optional={optional}>
        {origins.map((origin) => (
          <ChoiceChip
            key={origin}
            square
            on={field.value === origin}
            onClick={() => field.onChange(field.value === origin ? '' : origin)}
          >
            {ORIGIN_LABELS[origin]}
          </ChoiceChip>
        ))}
      </ChoiceGroup>
      {field.value === 'REFERRAL' && (
        <div className="flex min-w-0 flex-col gap-2 md:max-w-[420px]">
          {other.field.value ? (
            <TextField
              control={form.control}
              name="referredByName"
              label="Nome de quem indicou"
              autoComplete="off"
            />
          ) : chosen ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-sm font-medium text-label">
                Quem indicou
              </span>
              <span className="flex min-h-10 items-center gap-2 rounded-lg border border-surface-border px-3 py-1 text-sm">
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {chosen.name}
                </span>
                <Button
                  variant="link"
                  size="sm"
                  className="max-md:h-11"
                  onClick={() => referrer.field.onChange(null)}
                >
                  Trocar
                </Button>
              </span>
            </div>
          ) : (
            <PatientSearch
              label="Quem indicou"
              placeholder={SEARCH_PLACEHOLDER}
              exceptId={exceptId}
              onPick={({ id, name }) => referrer.field.onChange({ id, name })}
            />
          )}
          <Button
            variant="link"
            size="sm"
            className="self-start max-md:h-11"
            onClick={() => other.field.onChange(!other.field.value)}
          >
            {other.field.value
              ? 'Escolher um paciente'
              : 'Não é paciente: digitar o nome'}
          </Button>
        </div>
      )}
    </div>
  );
}

function PromotionsField({
  form,
  patient,
}: {
  form: PatientForm;
  patient?: PatientView;
}) {
  const [noPromotions, name] = useWatch({
    control: form.control,
    name: ['noPromotions', 'name'],
  });
  const saved = patient?.promotions;
  const first = name.trim() ? firstNameOf(name) : 'A pessoa';
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-xl border px-3.5 py-2',
        noPromotions
          ? 'border-info-soft-border bg-info-soft'
          : 'border-surface-border',
      )}
    >
      <CheckboxField
        control={form.control}
        name="noPromotions"
        label={<span className="font-medium">Não quer receber promoções</span>}
        hint="Sai das listas de sumidos e de aniversariantes, e não recebe o parabéns automático. Continua recebendo confirmação, lembrete, orientações, pós-atendimento e pesquisa de satisfação."
      />
      {noPromotions && (
        <p className="pb-1.5 pl-7 text-xs leading-[1.45]">
          {saved
            ? `Marcado por ${saved.by ?? 'a própria pessoa, pelo link do agendamento'}, em ${formatDateTime(new Date(saved.at))}.`
            : 'Marque só se foi um pedido da pessoa. Fica registrado quem marcou e quando, e o cadastro ganha a etiqueta "Não quer promoções".'}
        </p>
      )}
      {saved && !noPromotions && (
        <CheckboxField
          control={form.control}
          name="confirmedPromotions"
          label={`${first} pediu para voltar a receber promoções.`}
          className="pl-7"
        />
      )}
    </div>
  );
}

/** E-mail, endereço, origem, promoções, etiquetas e observações. */
export function ContactSection({
  form,
  tags,
  patient,
}: {
  form: PatientForm;
  tags: readonly TagWithCount[];
  patient?: PatientView;
}) {
  const tagIds = useController({ control: form.control, name: 'tagIds' });
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      <div className="grid grid-cols-1 items-start gap-3 sm:grid-cols-2">
        <TextField
          control={form.control}
          name="email"
          type="email"
          label="E-mail"
          autoComplete="off"
        />
        <MaskedField
          control={form.control}
          name="zipCode"
          label="CEP"
          mask="cep"
        />
        <TextField
          control={form.control}
          name="address"
          label="Endereço"
          placeholder="Rua, número, complemento, bairro e cidade"
          autoComplete="off"
          className="sm:col-span-2"
        />
      </div>
      <OriginFields form={form} exceptId={patient?.id} />
      <PromotionsField {...{ form, patient }} />
      <TagPicker
        tags={tags}
        value={tagIds.field.value}
        onChange={tagIds.field.onChange}
      />
      <TextareaField
        control={form.control}
        name="notes"
        label="Observações"
        rows={2}
      />
    </div>
  );
}

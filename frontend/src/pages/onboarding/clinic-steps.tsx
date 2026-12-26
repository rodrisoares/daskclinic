import { useState } from 'react';
import type { Control, UseFormReturn } from 'react-hook-form';
import { SelectField } from '@/components/form/choice-fields';
import { FieldError } from '@/components/form/field';
import { MaskedField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { ImagePicker } from '@/components/ui/image-picker';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';
import { useNotify } from '@/hooks/use-notify';
import {
  dayName,
  DEFAULT_PERIOD,
  periodsProblem,
} from '@/lib/clinic-settings/clinic-hours';
import { STATES } from '@/lib/clinic-settings/clinic-profile';
import type { ProfileValues } from '@/lib/clinic-settings/clinic-profile';
import {
  clinicSettingsApi,
  logoUrl,
} from '@/lib/clinic-settings/clinic-settings-api';
import type {
  ClinicProfile,
  DocumentType,
  Period,
  WeekDay,
} from '@/lib/clinic-settings/clinic-settings-api';
import { ImageProblem, prepareLogo } from '@/lib/images/image-file';
import { useImage } from '@/lib/images/use-image';
import type { ClinicType } from '@/lib/platform/clinics-api';
import { CLINIC_TYPES } from '@/lib/platform/clinic-texts';
import { clinicInitials } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { OptionCards } from './step-parts';

const TYPES: { value: ClinicType; detail: string }[] = [
  {
    value: 'FACIAL_HARMONIZATION',
    detail: 'Toxina, preenchimento, bioestimuladores',
  },
  {
    value: 'FACIAL_AND_BODY',
    detail: 'Limpeza de pele, drenagem, criolipólise',
  },
  { value: 'BODY', detail: 'Drenagem, criolipólise, massagem modeladora' },
  { value: 'MICROPIGMENTATION', detail: 'Sobrancelhas, lábios, design' },
  {
    value: 'LASER_HAIR_REMOVAL',
    detail: 'Áreas do corpo e pacotes de sessões',
  },
  { value: 'DERMATOLOGY', detail: 'Consultas, peelings, laser' },
  { value: 'OTHER', detail: 'Você monta a lista de serviços' },
];

export const TypeStep = ({
  type,
  error,
  onChange,
}: {
  type: ClinicType | null;
  error?: string;
  onChange: (type: ClinicType) => void;
}) => (
  <OptionCards
    name="tipo"
    label="Tipo de clínica"
    options={TYPES.map((option) => ({
      ...option,
      label: CLINIC_TYPES[option.value],
    }))}
    value={type}
    error={error}
    onChange={onChange}
    className="grid gap-2.5 sm:grid-cols-2"
  />
);

/** O logo vale na hora. Sem um, ficam as iniciais. */
function LogoRow({
  profile,
  name,
  onSaved,
}: {
  profile: ClinicProfile;
  name: string;
  onSaved: (profile: ClinicProfile) => void;
}) {
  const notify = useNotify();
  const [sending, setSending] = useState(false);
  const version = profile.logo?.version;
  const { src, onError } = useImage(version ? logoUrl(version) : null);
  const send = async (file: File) => {
    setSending(true);
    try {
      onSaved(await clinicSettingsApi.sendLogo(await prepareLogo(file)));
      notify.success('Logo salvo.');
    } catch (error) {
      if (error instanceof ImageProblem) notify.error(error.message);
      else notify.apiError(error);
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-dashed border-button-secondary-border px-3.5 dark:border-input-border/60 py-3">
      {src ? (
        <img
          src={src}
          alt="Logo da clínica"
          onError={onError}
          className="size-11 flex-none rounded-xl border border-surface-border bg-white object-contain p-0.5"
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-11 flex-none items-center justify-center rounded-xl bg-brand-soft font-heading font-semibold text-brand-soft-text"
        >
          {clinicInitials(name || profile.name)}
        </span>
      )}
      <span className="min-w-0 flex-1 basis-40 text-sm text-label">
        {version
          ? 'Logo da clínica (opcional).'
          : 'Logo (opcional). Sem logo, usamos as iniciais.'}
      </span>
      <ImagePicker
        variant="secondary"
        size="sm"
        icon={sending ? undefined : 'camera'}
        loading={sending}
        loadingText="Enviando..."
        className="max-md:h-11"
        onPick={(file) => void send(file)}
      >
        {version ? 'Trocar logo' : 'Enviar logo'}
      </ImagePicker>
    </div>
  );
}

const DOCUMENT_TYPES: { value: DocumentType; label: string }[] = [
  { value: 'CNPJ', label: 'CNPJ' },
  { value: 'CPF', label: 'CPF' },
];
const STATE_OPTIONS = STATES.map((value) => ({ value, label: value }));

export function ClinicStep<Output>({
  form,
  values,
  saved,
  postalCodeHint,
  profile,
  onLogo,
}: {
  form: UseFormReturn<ProfileValues, unknown, Output>;
  values: ProfileValues;
  saved: ProfileValues;
  postalCodeHint: string;
  profile: ClinicProfile;
  onLogo: (profile: ClinicProfile) => void;
}) {
  const control: Control<ProfileValues, unknown, Output> = form.control;
  const isCpf = values.documentType === 'CPF';
  const pickDocumentType = (type: DocumentType) => {
    if (type === values.documentType) return;
    form.setValue('documentType', type, { shouldDirty: true });
    // O número de um tipo não serve no outro.
    form.setValue(
      'document',
      type === saved.documentType ? saved.document : '',
      { shouldDirty: true },
    );
    form.clearErrors('document');
  };
  return (
    <div className="grid min-w-0 grid-cols-6 gap-x-3 gap-y-3.5 *:col-span-6">
      <TextField
        control={control}
        name="name"
        label="Nome da clínica"
        autoComplete="organization"
        maxLength={120}
      />
      <MaskedField
        control={control}
        name="phone"
        mask="phone"
        label="WhatsApp da clínica"
        optional
        hint="As pacientes falam com a clínica por aqui."
        className="md:col-span-3"
      />
      <TextField
        control={control}
        name="instagram"
        label="Instagram"
        optional
        placeholder="@"
        autoComplete="off"
        hint="Aparece no seu link de agendamento, para as pacientes conhecerem o seu trabalho."
        className="md:col-span-3"
      />
      <div className="flex min-w-0 flex-col items-start gap-1.5 md:col-span-2">
        <span className="text-sm font-medium text-label">Documento</span>
        <Segmented
          label="Tipo de documento"
          options={DOCUMENT_TYPES}
          value={values.documentType}
          onChange={pickDocumentType}
          className="md:h-11"
        />
      </div>
      <MaskedField
        key={values.documentType}
        control={control}
        name="document"
        mask={isCpf ? 'cpf' : 'cnpj'}
        label={isCpf ? 'CPF do(a) responsável' : 'CNPJ'}
        optional
        className="md:col-span-4"
      />
      <MaskedField
        control={control}
        name="postalCode"
        mask="cep"
        label="CEP"
        optional
        hint={<span role="status">{postalCodeHint}</span>}
      />
      <TextField
        control={control}
        name="street"
        label="Rua"
        optional
        className="md:col-span-4"
      />
      <TextField
        control={control}
        name="number"
        label="Número"
        optional
        className="md:col-span-2"
      />
      <TextField
        control={control}
        name="complement"
        label="Complemento"
        optional
        className="md:col-span-3"
      />
      <TextField
        control={control}
        name="district"
        label="Bairro"
        optional
        className="md:col-span-3"
      />
      <TextField
        control={control}
        name="city"
        label="Cidade"
        optional
        className="max-md:col-span-4 md:col-span-4"
      />
      <SelectField
        control={control}
        name="state"
        label="UF"
        placeholder="UF"
        options={STATE_OPTIONS}
        className="max-md:col-span-2 md:col-span-2"
      />
      <LogoRow profile={profile} name={values.name} onSaved={onLogo} />
    </div>
  );
}

const TIME =
  'h-11 min-w-0 rounded-md border border-input-border bg-surface-input px-2 text-base text-foreground focus:border-focus-ring focus:outline-2 focus:outline-offset-1 focus:outline-focus-ring aria-invalid:border-input-border-error md:h-[38px] md:w-[110px] md:px-2.5 md:text-sm';

/** O começo e o fim do dia. O intervalo de quem já tem um fica como está. */
function DayTimes({
  name,
  periods,
  problem,
  onChange,
}: {
  name: string;
  periods: Period[];
  problem: string;
  onChange: (periods: Period[]) => void;
}) {
  const last = periods.length - 1;
  const common = {
    type: 'time',
    'aria-invalid': problem ? true : undefined,
    'aria-describedby': problem ? `${name}-error` : undefined,
    className: TIME,
  };
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1 max-md:basis-full">
      <label className="flex min-w-0 items-center gap-1.5 text-[13px] text-label">
        <span className="max-sm:w-4">De</span>
        <input
          {...common}
          aria-label={`${name}: abre às`}
          value={periods[0].opensAt}
          onChange={({ target }) =>
            onChange(
              periods.map((period, i) =>
                i === 0 ? { ...period, opensAt: target.value } : period,
              ),
            )
          }
        />
      </label>
      <label className="flex min-w-0 items-center gap-1.5 text-[13px] text-label">
        <span className="max-sm:w-4">às</span>
        <input
          {...common}
          aria-label={`${name}: fecha às`}
          value={periods[last].closesAt}
          onChange={({ target }) =>
            onChange(
              periods.map((period, i) =>
                i === last ? { ...period, closesAt: target.value } : period,
              ),
            )
          }
        />
      </label>
      {last > 0 && (
        <span className="text-[13px] text-subtle">
          Intervalo de {periods[0].closesAt} às {periods[1].opensAt}
        </span>
      )}
      {problem && (
        <span className="basis-full">
          <FieldError id={`${name}-error`} message={problem} />
        </span>
      )}
    </span>
  );
}

export function HoursStep({
  saved,
  week,
  onChange,
}: {
  saved: WeekDay[];
  week: WeekDay[];
  onChange: (days: Record<number, Period[]>) => void;
}) {
  const notify = useNotify();
  const periodsOf = (weekday: number) =>
    saved.find((day) => day.weekday === weekday)?.periods ?? [];
  return (
    <>
      <ul className="flex flex-col overflow-hidden rounded-xl border border-surface-border">
        {week.map(({ weekday, periods }) => {
          const name = dayName(weekday);
          const isOn = periods.length > 0;
          const before = periodsOf(weekday);
          return (
            <li
              key={weekday}
              className="flex min-h-[59px] flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-overlay-divider px-3.5 py-2.5 first:border-t-0"
            >
              <span className="w-[84px] text-sm font-medium">{name}</span>
              <Switch
                on={isOn}
                aria-label={`${name}: clínica aberta`}
                onClick={() =>
                  onChange({
                    [weekday]: isOn
                      ? []
                      : before.length > 0
                        ? before
                        : [DEFAULT_PERIOD],
                  })
                }
              />
              <span
                className={cn(
                  'w-16 text-[13px]',
                  isOn ? 'text-success-soft-text' : 'text-subtle',
                )}
              >
                {isOn ? 'Aberto' : 'Fechado'}
              </span>
              {isOn && (
                <DayTimes
                  name={name}
                  periods={periods}
                  problem={periodsProblem(periods)}
                  onChange={(next) => onChange({ [weekday]: next })}
                />
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="secondary"
          size="sm"
          className="max-md:h-11"
          onClick={() => {
            const monday = week[0].periods;
            onChange({ 2: monday, 3: monday, 4: monday, 5: monday });
            notify.success('Horário de segunda copiado para terça a sexta.');
          }}
        >
          <Icon name="copy" size={16} strokeWidth={2} />
          Copiar a segunda para os dias úteis
        </Button>
        <span className="text-[13px] text-subtle">
          Feriados e intervalos você ajusta depois em Configurações.
        </span>
      </div>
    </>
  );
}

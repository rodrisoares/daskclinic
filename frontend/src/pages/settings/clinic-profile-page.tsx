import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';
import { SelectField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { MaskedField, TextField } from '@/components/form/text-fields';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { SectionCard } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { isBrandColor } from '@/lib/clinic-settings/brand-color';
import {
  COLOR_PROBLEM,
  profileDraft,
  profileSchema,
  PUBLIC_HOST,
  STATES,
  TIME_ZONES,
  toProfileValues,
} from '@/lib/clinic-settings/clinic-profile';
import type {
  PendingItem,
  ProfileValues,
} from '@/lib/clinic-settings/clinic-profile';
import { clinicSettingsApi } from '@/lib/clinic-settings/clinic-settings-api';
import type {
  ClinicProfile,
  DocumentType,
} from '@/lib/clinic-settings/clinic-settings-api';
import { useClinicProfile } from '@/lib/clinic-settings/use-clinic-settings';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { CLINIC_TYPES, optionsOf } from '@/lib/platform/clinic-texts';
import { useSession } from '@/lib/session/session';
import { useReadOnly } from '@/lib/subscription/read-only';
import { BrandCard } from './brand-card';
import { LinkCard } from './link-card';
import { PendingCard } from './pending-card';
import { useAddressLookup } from './use-address-lookup';
import { useSlugCheck } from './use-slug-check';

const DOCUMENT_TYPES: { value: DocumentType; label: string }[] = [
  { value: 'CNPJ', label: 'CNPJ' },
  { value: 'CPF', label: 'CPF' },
];
const STATE_OPTIONS = STATES.map((value) => ({ value, label: value }));
const TIME_ZONE_OPTIONS = Object.entries(TIME_ZONES).map(
  ([value, { label }]) => ({ value, label }),
);

function ProfileForm({
  profile,
  save,
}: {
  profile: ClinicProfile;
  save: ReturnType<typeof useClinicProfile>['save'];
}) {
  const notify = useNotify();
  const { reload } = useSession();
  const { isReadOnly } = useReadOnly();
  const saved = toProfileValues(profile);
  const form = useZodForm(profileSchema(saved), saved);
  const { control, reset, setValue } = form;
  // Sem ler os campos mexidos, o `keepDirtyValues` não sabe quais são.
  void form.formState.dirtyFields;
  const values = useWatch({ control }) as ProfileValues;
  const draft = profileDraft(profile, values);
  const slug = useSlugCheck(values.slug, profile.slug);
  const postalCodeHint = useAddressLookup(form, values.postalCode, saved);

  // O que outra aba salvou aparece nos campos em que a pessoa não mexeu.
  useEffect(() => {
    reset(toProfileValues(profile), {
      keepDirtyValues: true,
      keepErrors: true,
      keepIsSubmitted: true,
    });
  }, [reset, profile]);

  const pickDocumentType = (type: DocumentType) => {
    if (type === values.documentType) return;
    setValue('documentType', type, { shouldDirty: true });
    // O número de um tipo não serve no outro.
    setValue('document', type === saved.documentType ? saved.document : '', {
      shouldDirty: true,
    });
    form.clearErrors('document');
  };

  const goTo = (item: PendingItem) => {
    if (item === 'logo') {
      document.getElementById('logo-upload')?.focus();
      document.getElementById('logo-e-cor')?.scrollIntoView();
      return;
    }
    const field = {
      document: 'document',
      phone: 'phone',
      address: 'postalCode',
    } as const;
    document
      .getElementById(item === 'document' ? 'identificacao' : 'contato')
      ?.scrollIntoView();
    form.setFocus(field[item]);
  };

  const review = () =>
    new Promise<boolean>((resolve) => {
      void form.handleSubmit(
        () => resolve(true),
        () => resolve(false),
      )();
    });

  const saveAll = async (): Promise<boolean> => {
    const { changes } = draft;
    try {
      const next = await save(() => clinicSettingsApi.saveProfile(changes));
      reset(toProfileValues(next));
      // O nome e o fuso aparecem no menu e nas datas das outras telas.
      if (changes.name || changes.slug || changes.timezone) void reload();
      return true;
    } catch (error) {
      const { code, fields } =
        error instanceof ApiError ? error : { code: '', fields: {} };
      if (code === 'SLUG_TAKEN') {
        slug.markTaken();
        form.setFocus('slug');
        return false;
      }
      if (code === 'SLUG_CHANGE_LIMIT') {
        // Outra aba usou a última troca: o campo volta ao nome que vale.
        setValue('slug', profile.slug);
        form.resetField('slug');
        void save(() => clinicSettingsApi.profile()).catch(() => undefined);
        notify.apiError(error);
        return false;
      }
      if (Object.keys(fields).length > 0) {
        setFormApiError(form, error);
        return false;
      }
      throw error;
    }
  };

  const blocked = !isBrandColor(values.brandColor)
    ? COLOR_PROBLEM
    : slug.state === 'invalid' || slug.state === 'taken'
      ? 'Corrija o nome no link para salvar.'
      : slug.state === 'checking'
        ? 'Conferindo o nome no link...'
        : '';
  const isCpf = values.documentType === 'CPF';

  return (
    <>
      <PendingCard profile={profile} onGo={goTo} />
      <Form form={form} onSubmit={() => undefined}>
        <SectionCard
          anchor="identificacao"
          icon="store"
          title="Identificação"
          subtitle="Quem a clínica é para as pacientes."
        >
          <fieldset
            disabled={isReadOnly}
            className="grid min-w-0 gap-4 md:grid-cols-2"
          >
            <TextField
              control={control}
              name="name"
              label="Nome da clínica"
              autoComplete="organization"
              hint="Aparece para as pacientes no link público, nas mensagens e nos PDFs."
            />
            <SelectField
              control={control}
              name="type"
              label="Tipo de clínica"
              options={optionsOf(CLINIC_TYPES)}
              hint="Usado só para sugerir modelos de ficha e serviços."
            />
            <div className="flex min-w-0 flex-col items-start gap-1.5">
              <span className="text-sm font-medium text-label">Documento</span>
              <Segmented
                label="Tipo de documento"
                options={DOCUMENT_TYPES}
                value={values.documentType}
                onChange={pickDocumentType}
                disabled={isReadOnly}
              />
            </div>
            <MaskedField
              key={values.documentType}
              control={control}
              name="document"
              mask={isCpf ? 'cpf' : 'cnpj'}
              label={isCpf ? 'CPF do(a) responsável' : 'CNPJ'}
              hint="Aparece nos recibos, nos orçamentos e na política de privacidade do link, porque é a clínica quem responde pelos dados das pacientes."
            />
          </fieldset>
        </SectionCard>
        <BrandCard
          profile={profile}
          control={control}
          color={values.brandColor}
          readOnly={isReadOnly}
          save={save}
        />
        <SectionCard
          anchor="contato"
          icon="pin"
          title="Contato e endereço"
          subtitle='O endereço aparece no link público, com o botão "Como chegar", e nas mensagens com as instruções.'
        >
          <fieldset
            disabled={isReadOnly}
            className="grid min-w-0 grid-cols-6 gap-4 *:col-span-6"
          >
            <MaskedField
              control={control}
              name="phone"
              mask="phone"
              label="Telefone e WhatsApp"
              autoComplete="off"
              hint="O botão de WhatsApp do link abre este número."
              className="md:col-span-3"
            />
            <TextField
              control={control}
              name="instagram"
              label="Instagram"
              placeholder="@"
              autoComplete="off"
              hint="Aparece no seu link de agendamento, para as pacientes conhecerem o seu trabalho."
              className="md:col-span-3"
            />
            <MaskedField
              control={control}
              name="postalCode"
              mask="cep"
              label="CEP"
              hint={<span role="status">{postalCodeHint}</span>}
              className="md:col-span-3 md:col-end-4"
            />
            <TextField
              control={control}
              name="street"
              label="Rua"
              className="md:col-span-4"
            />
            <TextField
              control={control}
              name="number"
              label="Número"
              className="max-md:col-span-3 md:col-span-2"
            />
            <TextField
              control={control}
              name="complement"
              label="Complemento"
              className="max-xl:col-span-3 xl:col-span-2"
            />
            <TextField
              control={control}
              name="district"
              label="Bairro"
              className="md:col-span-3 xl:col-span-2"
            />
            <TextField
              control={control}
              name="city"
              label="Cidade"
              className="max-xl:col-span-4 xl:col-span-1"
            />
            <SelectField
              control={control}
              name="state"
              label="UF"
              placeholder="UF"
              options={STATE_OPTIONS}
              className="max-xl:col-span-2 xl:col-span-1"
            />
          </fieldset>
        </SectionCard>
        <SectionCard
          icon="clock"
          title="Fuso horário"
          subtitle="Vale para todos da equipe, mesmo para quem acessa de outro lugar."
        >
          <fieldset disabled={isReadOnly} className="min-w-0 md:max-w-[420px]">
            <SelectField
              control={control}
              name="timezone"
              label="Fuso da clínica"
              options={TIME_ZONE_OPTIONS}
              hint="A agenda, os avisos e os relatórios mostram as horas neste fuso. Os horários ficam gravados em UTC, então mudar o fuso não move nenhum agendamento."
            />
          </fieldset>
        </SectionCard>
        <LinkCard
          control={control}
          profile={profile}
          state={slug.state}
          readOnly={isReadOnly}
        />
      </Form>
      <SaveChanges
        changes={draft.rows}
        effects={draft.effects}
        acknowledge={
          draft.changes.slug
            ? `Entendi que ${PUBLIC_HOST}${profile.slug} deixa de funcionar e que preciso atualizar onde ele foi divulgado.`
            : ''
        }
        blocked={blocked}
        onReview={review}
        onSave={saveAll}
        savedMessage="Dados da clínica salvos. A mudança fica na auditoria, com o antes e o depois."
        onDiscard={() => reset(toProfileValues(profile))}
      />
    </>
  );
}

function OwnerClinicProfilePage() {
  const { query, save } = useClinicProfile();
  return (
    <SettingsPage
      title="Dados da clínica"
      description="Nome, documento, logo, cor, contato, fuso e o endereço do link público. Só os donos mudam as configurações, e tudo fica na auditoria."
      query={query}
      skeleton={{ mobile: [555, 943, 830, 242], desktop: [307, 536, 454, 202] }}
    >
      {(profile) => <ProfileForm profile={profile} save={save} />}
    </SettingsPage>
  );
}

/** Configurações › Dados da clínica. */
export function ClinicProfilePage() {
  return <OwnersOnly>{() => <OwnerClinicProfilePage />}</OwnersOnly>;
}

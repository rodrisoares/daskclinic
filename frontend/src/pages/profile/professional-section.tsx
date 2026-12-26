import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { DraftTextField } from '@/components/form/draft-text-field';
import { Icon } from '@/components/icon';
import { ProfessionalPhotoControl } from '@/components/professionals/professional-photo';
import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useNotify } from '@/hooks/use-notify';
import { errorMessage, isSessionOver } from '@/lib/api/api-error';
import { professionalPath } from '@/lib/professionals/paths';
import {
  cleanName,
  profileErrors,
  toFieldValues,
} from '@/lib/professionals/professional-draft';
import type { ProfessionalFields } from '@/lib/professionals/professional-draft';
import { myProfessionalApi } from '@/lib/professionals/professionals-api';
import type {
  MyProfessionalView,
  ProfileChanges,
} from '@/lib/professionals/professionals-api';
import { useSaveMyProfessional } from '@/lib/professionals/use-professionals';
import { colorName } from '@/lib/services/service-texts';
import { useReadOnly } from '@/lib/subscription/read-only';
import { MyProfessionalSection } from './my-professional-section';

type Texts = Pick<ProfessionalFields, 'displayName' | 'specialty' | 'council'>;
const TEXTS = ['displayName', 'specialty', 'council'] as const;

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <>
    <dt className="text-subtle max-md:not-first:mt-1.5">{label}</dt>
    <dd className="min-w-0 wrap-anywhere">{children}</dd>
  </>
);

/** O que só os donos mudam, para a pessoa saber como está. */
function SetByOwners({
  view: { professional, serviceNames, holderName },
}: {
  view: MyProfessionalView;
}) {
  const isOwner = professional.role === 'OWNER';
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-raised p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[15px] font-semibold">
          <Icon name="lock" size={16} strokeWidth={2} />
          Definido pelos donos
        </h3>
        {isOwner ? (
          <Link
            to={professionalPath(professional.id)}
            className="text-[13px] font-medium text-link hover:underline max-md:py-2"
          >
            Abrir Configurações › Profissionais
          </Link>
        ) : (
          holderName && (
            <span className="text-[13px] wrap-anywhere text-subtle">
              Para mudar, fale com {holderName}.
            </span>
          )
        )}
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-sm md:grid-cols-[200px_minmax(0,1fr)] md:gap-y-2.5">
        <Row label="Serviços que realiza">
          {serviceNames.length === 0 ? (
            'Nenhum ainda'
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {serviceNames.map((name) => (
                <li
                  key={name}
                  className="rounded-2xl border border-button-secondary-border bg-surface px-2.5 dark:border-input-border/60 py-[3px] text-[13px]"
                >
                  {name}
                </li>
              ))}
            </ul>
          )}
        </Row>
        <Row label="Sala preferida">
          <span className="text-subtle">Em breve</span>
        </Row>
        <Row label="Comissão">
          <span className="text-subtle">Em breve</span>
        </Row>
        <Row label="Cor na agenda">
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              style={{ background: professional.color }}
              className="size-4 flex-none rounded-full"
            />
            {colorName(professional.color)}
          </span>
        </Row>
        <Row label="Aparece no link público">
          {professional.showOnline ? 'Sim' : 'Não'}
        </Row>
      </dl>
    </div>
  );
}

function ProfessionalForm({ view }: { view: MyProfessionalView }) {
  const { professional } = view;
  const save = useSaveMyProfessional();
  const notify = useNotify();
  const { isReadOnly } = useReadOnly();
  /** Só o que a pessoa mexeu: o que um dono salvar aparece no resto. */
  const [draft, setDraft] = useState<Partial<Texts>>({});
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');
  const saved = toFieldValues(professional);
  const values: Texts = { ...saved, ...draft };
  const errors = profileErrors(values);
  const changed = TEXTS.filter(
    (field) => cleanName(values[field]) !== cleanName(saved[field]),
  );
  const shown = (field: keyof Texts) => (tried ? errors[field] : '');
  const set = (next: Partial<Texts>) => {
    setDraft((before) => ({ ...before, ...next }));
    setFailure('');
  };

  const submit = async () => {
    if (saving) return;
    setTried(true);
    if (TEXTS.some((field) => errors[field])) return;
    if (changed.length === 0) {
      setDraft({});
      setTried(false);
      notify.info('Nada mudou no perfil.');
      return;
    }
    const changes: ProfileChanges = Object.fromEntries(
      changed.map((field) => [field, cleanName(values[field]) || null]),
    );
    setSaving(true);
    setFailure('');
    try {
      await save(() => myProfessionalApi.save(changes));
      setDraft({});
      setTried(false);
      notify.success('Perfil profissional salvo.');
    } catch (error) {
      if (!isSessionOver(error)) setFailure(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <ProfessionalPhotoControl
        large
        professional={professional}
        hint="Aparece na agenda e no link público."
        onSend={(image) => save(() => myProfessionalApi.sendPhoto(image))}
        onRemove={() => save(() => myProfessionalApi.removePhoto())}
      />
      <form
        noValidate
        className="flex flex-col gap-[18px]"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {failure && <Notice tone="error">{failure}</Notice>}
        <fieldset
          disabled={isReadOnly || saving}
          className="grid min-w-0 gap-4 md:grid-cols-2"
        >
          <DraftTextField
            label="Nome de exibição"
            value={values.displayName}
            error={shown('displayName')}
            hint="Como as pacientes veem você no link público."
            onChange={(displayName) => set({ displayName })}
          />
          <DraftTextField
            label="Especialidade"
            value={values.specialty}
            error={shown('specialty')}
            onChange={(specialty) => set({ specialty })}
          />
          <DraftTextField
            label="Registro no conselho"
            optional
            value={values.council}
            error={shown('council')}
            placeholder="Ex.: CRBM 12345, COREN 123456"
            hint="Aparece no link público e nos termos que a paciente assina."
            className="md:col-span-2 md:max-w-[360px]"
            onChange={(council) => set({ council })}
          />
        </fieldset>
        {professional.missingCouncil && (
          <Notice tone="warning">
            Você faz um injetável e está sem registro no conselho. Ele sai nos
            termos assinados.
          </Notice>
        )}
        <div className="border-t border-overlay-divider pt-3.5">
          <WriteButton
            type="submit"
            size="md"
            loading={saving}
            loadingText="Salvando..."
            className="max-md:h-12 max-md:w-full"
          >
            Salvar o perfil
          </WriteButton>
        </div>
      </form>
      {changed.length > 0 && (
        <UnsavedGuard
          asking={false}
          busy={saving}
          onDiscard={() => setDraft({})}
          onKeepEditing={() => undefined}
        />
      )}
      <SetByOwners view={view} />
    </>
  );
}

/** Meu perfil › Perfil profissional. */
export const ProfessionalSection = () => (
  <MyProfessionalSection
    title="Perfil profissional"
    description="Como as pacientes e a equipe veem você. Aparece na agenda, no link público e nos termos assinados."
    skeleton={[
      'h-[72px]',
      'h-[330px] md:h-[195px]',
      'h-[63px] md:h-[53px]',
      'h-[510px] md:h-[280px]',
    ]}
  >
    {(view) => <ProfessionalForm view={view} />}
  </MyProfessionalSection>
);

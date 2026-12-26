import { useId, useMemo, useState } from 'react';
import { Form } from '@/components/form/form';
import { WriteButton } from '@/components/subscription/write-button';
import { LoadFailure } from '@/components/ui/load-failure';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePatientAccess } from '@/lib/patients/patient-access';
import {
  changesOf,
  patientSchema,
  SECTIONS,
  valuesOf,
} from '@/lib/patients/patient-form';
import type { PatientValues, SectionId } from '@/lib/patients/patient-form';
import { missingText } from '@/lib/patients/patient-texts';
import { patientsApi } from '@/lib/patients/patients-api';
import type {
  PatientFields,
  PatientView,
  TagWithCount,
} from '@/lib/patients/patients-api';
import { useOwners } from '@/lib/patients/use-patient-form';
import { usePatient, usePatientActions } from '@/lib/patients/use-patients';
import { clinicDay } from '@/lib/platform/platform-days';
import { cn } from '@/lib/utils';
import {
  ContactSection,
  HealthSection,
  IdentificationSection,
} from './patient-sections';

interface EditProps {
  open: boolean;
  onClose: () => void;
  target: { id: string; name: string };
  tags: readonly TagWithCount[];
  timeZone: string;
  /** Aberta em Cadastros incompletos: o aviso diz se saiu da lista. */
  fromIncomplete?: boolean;
  /** A seção que abre primeiro. */
  startAt?: SectionId;
}

const WIDTH = 780;
const TITLE = 'Editar cadastro';

function EditForm({
  open,
  onClose,
  patient,
  tags,
  timeZone,
  fromIncomplete = false,
  startAt = 'identification',
}: Omit<EditProps, 'target'> & { patient: PatientView }) {
  const id = useId();
  const notify = useNotify();
  const { isSupport } = usePatientAccess();
  const { change } = usePatientActions();
  const today = clinicDay(useNow(), timeZone);
  const [section, setSection] = useState<SectionId>(startAt);
  const schema = useMemo(
    () =>
      patientSchema({
        today,
        canMissGuardian: patient.guardian === null,
        hadNoPromotions: patient.noPromotions,
      }),
    [today, patient],
  );
  const form = useZodForm<PatientValues, PatientFields>(
    schema,
    valuesOf(patient),
  );
  const { errors, isDirty, isSubmitting } = form.formState;
  const owners = useOwners(form, patient.id);
  const missing = patient.missing.length;
  const wrong = SECTIONS.filter(({ fields }) =>
    fields.some((field) => field in errors),
  );

  /** Leva à primeira seção com aviso, se a aberta não tem nenhum. */
  const showWrong = () => {
    const names = Object.keys(form.formState.errors);
    const withError = SECTIONS.filter(({ fields }) =>
      fields.some((field) => names.includes(field)),
    );
    if (withError.length === 0) return;
    if (!withError.some((item) => item.id === section)) {
      setSection(withError[0].id);
    }
  };

  const save = async (fields: PatientFields) => {
    const changes = changesOf(patient, fields);
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    try {
      const saved = await change(() => patientsApi.save(patient.id, changes));
      onClose();
      notify.success(
        saved.missing.length > 0
          ? `Cadastro atualizado. Ainda falta: ${missingText(saved.missing)}.`
          : fromIncomplete
            ? `Cadastro completo. ${saved.name} saiu desta lista.`
            : 'Cadastro atualizado.',
      );
    } catch (error) {
      setFormApiError(form, error);
      showWrong();
    }
  };

  const tabId = (item: SectionId) => `${id}-tab-${item}`;
  const move = (from: number, key: string) => {
    const last = SECTIONS.length - 1;
    const next = {
      ArrowRight: from === last ? 0 : from + 1,
      ArrowLeft: from === 0 ? last : from - 1,
      Home: 0,
      End: last,
    }[key];
    if (next === undefined) return false;
    setSection(SECTIONS[next].id);
    document.getElementById(tabId(SECTIONS[next].id))?.focus();
    return true;
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={TITLE}
      subtitle={patient.name}
      width={WIDTH}
      dirty={isDirty}
      busy={isSubmitting}
      closeLabel="Fechar sem salvar"
      footer={
        <>
          <span className="mr-auto flex min-w-0 flex-col gap-0.5 self-center text-xs leading-[1.45] text-subtle max-md:basis-full md:max-w-[440px]">
            As alterações ficam registradas no histórico de alterações do
            cadastro.
            {wrong.length > 0 && (
              <span role="alert" className="text-[13px] text-error-text">
                Não foi salvo. Corrija os campos com aviso em{' '}
                {wrong.map(({ label }) => label).join(' e em ')}.
              </span>
            )}
          </span>
          <ModalCancel busy={isSubmitting} />
          <WriteButton
            type="submit"
            form={id}
            loading={isSubmitting}
            loadingText="Salvando..."
          >
            Salvar alterações
          </WriteButton>
        </>
      }
    >
      <div
        role="tablist"
        aria-label="Seções do cadastro"
        className="flex flex-wrap gap-1.5 border-b border-overlay-divider pb-3.5"
      >
        {SECTIONS.map((item, index) => {
          const on = item.id === section;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={tabId(item.id)}
              aria-selected={on}
              aria-controls={`${id}-panel`}
              tabIndex={on ? 0 : -1}
              onClick={() => setSection(item.id)}
              onKeyDown={(event) => {
                if (move(index, event.key)) event.preventDefault();
              }}
              className={cn(
                'flex min-h-10 flex-[1_1_140px] items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium max-md:min-h-11',
                on ? 'bg-surface-active text-info-text' : 'text-label',
              )}
            >
              {item.label}
              {item.id === 'identification' && missing > 0 && (
                <StatusTag tone="warning" className="ml-auto px-2 py-px">
                  {missing === 1 ? 'Falta 1' : `Faltam ${missing}`}
                </StatusTag>
              )}
            </button>
          );
        })}
      </div>
      <Form id={id} form={form} onSubmit={save} className="pt-0.5">
        <div
          role="tabpanel"
          id={`${id}-panel`}
          aria-labelledby={tabId(section)}
          className="flex min-w-0 flex-col gap-3.5"
        >
          {section === 'identification' && (
            <>
              {missing > 0 && (
                <Notice tone="warning">
                  Falta preencher: {missingText(patient.missing)}. Os campos que
                  faltam estão marcados.
                </Notice>
              )}
              <IdentificationSection {...{ form, today, owners, patient }} />
            </>
          )}
          {section === 'health' && (
            <HealthSection
              form={form}
              hidden={isSupport || patient.health === null}
            />
          )}
          {section === 'contact' && (
            <ContactSection {...{ form, tags, patient, timeZone }} />
          )}
        </div>
      </Form>
    </Modal>
  );
}

/** A janela Editar cadastro, em 3 seções que abrem em qualquer ordem. */
export function EditPatientDialog({ target, ...props }: EditProps) {
  const query = usePatient(target.id);
  // O cadastro de quando a janela abriu: uma nova busca não apaga o digitado.
  const [patient, setPatient] = useState<PatientView | null>(null);
  if (!patient && query.data) setPatient(query.data);
  if (patient) return <EditForm {...props} patient={patient} />;
  return (
    <Modal
      open={props.open}
      onClose={props.onClose}
      title={TITLE}
      subtitle={target.name}
      width={WIDTH}
    >
      {query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          <LoadingLabel />
          <Skeleton className="h-14 rounded-lg" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton
                key={item}
                className="h-[74px] rounded-lg md:h-[66px]"
              />
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

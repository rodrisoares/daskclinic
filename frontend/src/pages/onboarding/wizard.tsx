import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useWatch } from 'react-hook-form';
import { useSearchParams } from 'react-router';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useMediaQuery, WIDE_QUERY } from '@/hooks/use-media-query';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { periodsProblem } from '@/lib/clinic-settings/clinic-hours';
import {
  instagramUser,
  profileDraft,
  profileSchema,
  PUBLIC_HOST,
  toProfileValues,
} from '@/lib/clinic-settings/clinic-profile';
import type { ProfileValues } from '@/lib/clinic-settings/clinic-profile';
import type { Period } from '@/lib/clinic-settings/clinic-settings-api';
import { parseMoney } from '@/lib/format/format';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { onboardingApi } from '@/lib/onboarding/onboarding-api';
import type {
  OnboardingAttending,
  OnboardingView,
} from '@/lib/onboarding/onboarding-api';
import {
  changedDays,
  draftedWeek,
  isBlankPerson,
  LAST_STEP,
  newPerson,
  peopleErrors,
  rowErrorsOf,
  savedAttending,
  savedServices,
  seatsWith,
  serviceErrors,
  STEP_NAMES,
  stepOf,
  toPersonInput,
  toServiceInput,
  withNewType,
} from '@/lib/onboarding/onboarding-drafts';
import type {
  PersonRow,
  RowErrors,
  ServiceRow,
} from '@/lib/onboarding/onboarding-drafts';
import type { ClinicType } from '@/lib/platform/clinics-api';
import { CLINIC_TYPES } from '@/lib/platform/clinic-texts';
import { useSession } from '@/lib/session/session';
import { useAddressLookup } from '@/pages/settings/use-address-lookup';
import { AttendingStep } from './attending-step';
import { ClinicStep, HoursStep, TypeStep } from './clinic-steps';
import { LinkPreview } from './link-preview';
import type { PreviewData } from './link-preview';
import { LinkStep } from './link-step';
import { ServicesStep } from './services-step';
import { TeamStep } from './team-step';

/** Faz uma gravação e põe na tela o que ela devolve. */
export type SaveOnboarding = (
  action: () => Promise<OnboardingView>,
) => Promise<OnboardingView>;

const TEXTS = [
  [
    'Que tipo de clínica é a sua?',
    'Usamos para sugerir os serviços. Dá para mudar tudo depois.',
  ],
  ['Os dados da clínica', 'Aparecem no seu link de agendamento e nos recibos.'],
  [
    'Quando a clínica abre?',
    'Os horários do link público e da agenda seguem este horário.',
  ],
  [
    'Você também atende?',
    'Se sim, você ganha agenda e aparece no link para as pacientes marcarem com você.',
  ],
  [
    'Estes são os seus serviços?',
    'Separamos os mais comuns para o tipo da sua clínica. Desmarque o que não faz e ajuste preço e duração.',
  ],
  [
    'Quer convidar a equipe agora?',
    'Opcional. Cada pessoa entra com o próprio login e vê só o que o papel dela permite.',
  ],
  [
    'Sua clínica está pronta!',
    'Este é o endereço do seu link. A página de agendamento chega em breve.',
  ],
];

interface Drafts {
  type: ClinicType | null;
  week: Record<number, Period[]>;
  attending: Partial<OnboardingAttending>;
  services: ServiceRow[] | null;
  people: PersonRow[];
}

const emptyDrafts = (): Drafts => ({
  ...{ type: null, week: {}, attending: {}, services: null },
  people: [newPerson()],
});

const SHORT_ERROR =
  'Para enviar os convites, aumente as vagas ou tire um convite de profissional.';

/**
 * Os 7 passos. O que foi preenchido e não foi salvo fica guardado aqui, e ir e
 * voltar entre os passos não o perde.
 */
export function Wizard({
  view,
  save,
  refetch,
}: {
  view: OnboardingView;
  save: SaveOnboarding;
  refetch: () => void;
}) {
  const notify = useNotify();
  const { reload } = useSession();
  const isWide = useMediaQuery(WIDE_QUERY);
  const [params, setParams] = useSearchParams();
  const step = stepOf(params.get('passo'), view.step);
  const [drafts, setDrafts] = useState(emptyDrafts);
  const [errors, setErrors] = useState<RowErrors<string>>({});
  /** Tentou continuar com algo faltando neste passo. */
  const [triedStep, setTriedStep] = useState(0);
  const [working, setWorking] = useState<'next' | 'skip' | null>(null);
  const [asking, setAsking] = useState(false);
  const [isPreviewOpen, setPreviewOpen] = useState(false);
  const change = (changes: Partial<Drafts>) =>
    setDrafts((previous) => ({ ...previous, ...changes }));

  const { clinic } = view;
  const saved = toProfileValues(clinic);
  const form = useZodForm(profileSchema(saved), saved);
  // Sem ler os campos mexidos, o `keepDirtyValues` não sabe quais são.
  void form.formState.dirtyFields;
  const values = useWatch({ control: form.control }) as ProfileValues;
  const postalCodeHint = useAddressLookup(form, values.postalCode, saved);
  const { reset } = form;
  useEffect(() => {
    reset(toProfileValues(clinic), {
      ...{ keepDirtyValues: true, keepErrors: true, keepIsSubmitted: true },
    });
  }, [reset, clinic]);

  // O tipo tem o passo dele.
  const { type: _type, ...clinicChanges } = profileDraft(
    clinic,
    values,
  ).changes;
  const type = drafts.type ?? clinic.type;
  const week = draftedWeek(view.week, drafts.week);
  const newDays = changedDays(view.week, drafts.week);
  const attendingSaved = savedAttending(view);
  const attending = { ...attendingSaved, ...drafts.attending };
  const services = drafts.services ?? savedServices(view, clinic.type);
  const people = drafts.people;
  const invites = people.filter((row) => toPersonInput(row));

  const isAttendingDirty =
    attending.alsoAttends !== attendingSaved.alsoAttends ||
    (attending.alsoAttends &&
      (attending.displayName !== attendingSaved.displayName ||
        (attending.specialty ?? '') !== (attendingSaved.specialty ?? '') ||
        attending.color !== attendingSaved.color));
  const dirty = [
    type !== clinic.type,
    Object.keys(clinicChanges).length > 0,
    newDays.length > 0,
    isAttendingDirty,
    drafts.services !== null &&
      JSON.stringify(drafts.services) !==
        JSON.stringify(savedServices(view, clinic.type)),
    people.some((row) => !isBlankPerson(row)),
    false,
  ];
  const isDirty = dirty.some(Boolean);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLFormElement>(null);
  const shownStep = useRef(step);
  // Passo novo começa no topo, e o leitor de tela diz qual é.
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0, behavior: 'instant' });
    titleRef.current?.focus({ preventScroll: true });
    setErrors({});
    setTriedStep(0);
  }, [step]);

  // O primeiro campo com erro recebe o foco.
  const [errorFocus, setErrorFocus] = useState(0);
  useEffect(() => {
    if (errorFocus === 0) return;
    const invalid = bodyRef.current?.querySelector<HTMLElement>(
      'input[aria-invalid="true"], [aria-invalid="true"] input',
    );
    (
      invalid ?? bodyRef.current?.querySelector<HTMLElement>('[role="alert"]')
    )?.scrollIntoView({ block: 'center' });
    invalid?.focus({ preventScroll: true });
  }, [errorFocus]);

  // O passo fica no endereço desde o começo: sem ele, o Voltar do navegador
  // abriria o passo em que a pessoa parou, e não o anterior.
  const isInAddress = params.get('passo') === String(step);
  useEffect(() => {
    if (!isInAddress) setParams({ passo: String(step) }, { replace: true });
  }, [isInAddress, setParams, step]);

  const goTo = (next: number) => setParams({ passo: String(next) });
  const refuse = (next: RowErrors<string> = {}) => {
    setErrors(next);
    setTriedStep(step);
    setErrorFocus((count) => count + 1);
  };
  /** Mexer num campo tira o aviso dele. */
  const clearError = (key: string, fields: string[]) =>
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const rest = Object.fromEntries(
        Object.entries(previous[key]).filter(
          ([name]) => !fields.includes(name),
        ),
      );
      return { ...previous, [key]: rest };
    });

  const run = async (
    what: 'next' | 'skip',
    action: () => Promise<OnboardingView>,
    onRefused: (fields: Record<string, string>, error: unknown) => boolean,
  ): Promise<OnboardingView | null> => {
    setWorking(what);
    try {
      const next = await save(action);
      // O nome da clínica, a agenda e o passo em que parou estão na sessão.
      if (!next.isCompleted) void reload();
      return next;
    } catch (error) {
      const { fields = {}, code = '' } = error instanceof ApiError ? error : {};
      if (onRefused(fields, error)) return null;
      notify.apiError(error);
      // A equipe, as vagas ou o próprio passo a passo mudaram em outra aba.
      if (['CONFLICT', 'NO_FREE_SEAT', 'NOT_FOUND'].includes(code)) {
        refetch();
        void reload();
      }
      return null;
    } finally {
      setWorking(null);
    }
  };

  const saveType = async () => {
    if (!type) {
      refuse();
      return false;
    }
    const next = await run(
      'next',
      () => onboardingApi.saveType(type),
      () => false,
    );
    if (!next) return false;
    setDrafts((previous) => ({
      ...previous,
      type: null,
      services:
        previous.services && type !== clinic.type
          ? withNewType(savedServices(next, type), previous.services)
          : previous.services,
    }));
    return true;
  };

  const saveClinic = async () => {
    if (!(await form.trigger(undefined, { shouldFocus: true }))) return false;
    const next = await run(
      'next',
      () => onboardingApi.saveClinic(clinicChanges),
      (fields, error) => {
        if (Object.keys(fields).length === 0) return false;
        setFormApiError(form, error);
        return true;
      },
    );
    if (!next) return false;
    reset(toProfileValues(next.clinic));
    return true;
  };

  const saveHours = async () => {
    if (week.some(({ periods }) => periodsProblem(periods))) {
      refuse();
      return false;
    }
    const next = await run(
      'next',
      () => onboardingApi.saveHours(newDays),
      () => false,
    );
    if (next) change({ week: {} });
    return next !== null;
  };

  const saveAttending = async () => {
    const { alsoAttends, displayName, specialty, color } = attending;
    if (alsoAttends) {
      const name = displayName.trim();
      const problems = {
        ...(!name && {
          displayName: 'Digite como você quer aparecer na agenda e no link.',
        }),
        ...(name.length > 120 && { displayName: 'Use até 120 caracteres.' }),
        ...((specialty ?? '').trim().length > 80 && {
          specialty: 'Use até 80 caracteres.',
        }),
        ...(view.seats.others.length + 1 > view.seats.total && {
          seats: 'Para também atender, aumente as vagas.',
        }),
      };
      if (Object.keys(problems).length > 0) {
        refuse({ attending: problems });
        return false;
      }
    }
    const next = await run(
      'next',
      () =>
        onboardingApi.saveAttending(
          alsoAttends
            ? {
                ...{ alsoAttends, color, displayName: displayName.trim() },
                specialty: specialty?.trim() || null,
              }
            : { alsoAttends },
        ),
      (fields) => {
        if (!fields.displayName && !fields.specialty) return false;
        refuse({ attending: fields });
        return true;
      },
    );
    if (next) change({ attending: {} });
    return next !== null;
  };

  const saveServices = async () => {
    const problems = serviceErrors(services);
    if (Object.keys(problems).length > 0) {
      refuse(problems);
      return false;
    }
    const rows = services.filter(({ id, isOffered }) => id || isOffered);
    const next = await run(
      'next',
      () => onboardingApi.saveServices(rows.map(toServiceInput)),
      (fields) => {
        const found = rowErrorsOf(fields, rows, {
          ...{ durationMinutes: 'duration', priceCents: 'price' },
        });
        if (Object.keys(found).length === 0) return false;
        refuse(found);
        return true;
      },
    );
    if (next) change({ services: null });
    return next !== null;
  };

  const skipInvites = async () => {
    const next =
      view.step > step ||
      (await run('skip', onboardingApi.skipInvites, () => false));
    if (next) change({ people: [newPerson()] });
    return Boolean(next);
  };

  const saveTeam = async () => {
    const problems = peopleErrors(people);
    const { isShort } = seatsWith(view, people);
    if (Object.keys(problems).length > 0 || isShort) {
      refuse(problems);
      return false;
    }
    if (invites.length === 0) return skipInvites();
    const next = await run(
      'next',
      () =>
        onboardingApi.invite(
          invites.flatMap((row) => toPersonInput(row) ?? []),
        ),
      (fields) => {
        const found = rowErrorsOf(fields, invites, {});
        if (Object.keys(found).length === 0) return false;
        refuse(found);
        return true;
      },
    );
    if (!next) return false;
    change({ people: [newPerson()] });
    notify.success(
      invites.length === 1
        ? 'Convite enviado. Ele vale 7 dias.'
        : `${invites.length} convites enviados. Eles valem 7 dias.`,
    );
    return true;
  };

  /** Concluído, a própria tela leva ao Início. */
  const complete = () => run('next', onboardingApi.complete, () => false);
  const finish = () => {
    // Concluído, o que ficou por salvar num passo se perderia.
    if (isDirty) setAsking(true);
    else void complete();
  };

  const SAVES = [
    ...[saveType, saveClinic, saveHours, saveAttending, saveServices, saveTeam],
  ];
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (working) return;
    if (step === LAST_STEP) return finish();
    // Um passo já salvo, sem mudança, não grava de novo.
    if (view.step > step && !dirty[step - 1]) return goTo(step + 1);
    if (await SAVES[step - 1]()) goTo(step + 1);
  };

  const isTried = triedStep === step;
  const [title, help] = TEXTS[step - 1];
  const nextText =
    step === LAST_STEP
      ? 'Ir para o Início'
      : step === 6 && invites.length > 0
        ? `Enviar ${invites.length === 1 ? '1 convite' : `${invites.length} convites`} e continuar`
        : 'Continuar';

  const street = [
    values.street.trim(),
    values.number.trim(),
    values.complement.trim(),
  ];
  const place = [values.city.trim(), values.state];
  const preview: PreviewData = {
    name: values.name.trim() || 'Sua clínica',
    type: type ? CLINIC_TYPES[type] : '',
    address: [
      street.filter(Boolean).join(', '),
      values.district.trim(),
      place.filter(Boolean).join(', '),
    ]
      .filter(Boolean)
      .join(' · '),
    instagram: instagramUser(values.instagram),
    brandColor: clinic.brandColor,
    logoVersion: clinic.logo?.version ?? null,
    services: (type === clinic.type ? services : savedServices(view, type))
      .filter(
        ({ name, isOffered, showOnline }) =>
          isOffered && showOnline && name.trim(),
      )
      .map(({ name, duration, price }) => ({
        ...{ name: name.trim(), minutes: Number(duration) },
        priceCents: parseMoney(price) ?? 0,
      })),
    week,
    people: [
      ...(attending.alsoAttends
        ? [
            {
              name: attending.displayName.trim() || view.attending.displayName,
              note: attending.specialty?.trim() ?? '',
              color: attending.color,
            },
          ]
        : []),
      ...[
        ...view.invites,
        ...(step >= 6 ? people.filter(({ name }) => name.trim()) : []),
      ]
        .filter(({ role }) => role === 'PROFESSIONAL')
        .map(({ name }) => ({
          ...{ name: name.trim(), note: 'depois do aceite', color: null },
        })),
    ],
  };
  const previewCaption = (
    <span className="text-[13px] wrap-anywhere text-subtle">
      {PUBLIC_HOST}
      {clinic.slug} · como a paciente vê no celular
    </span>
  );

  const progressText = `Passo ${step} de ${LAST_STEP} · ${STEP_NAMES[step - 1]}`;
  return (
    <>
      <div
        role="progressbar"
        aria-label="Progresso do passo a passo"
        aria-valuemin={1}
        aria-valuemax={LAST_STEP}
        aria-valuenow={step}
        aria-valuetext={progressText}
        className="h-1.5 bg-surface-border"
      >
        <div
          style={{ width: `${(step / LAST_STEP) * 100}%` }}
          className="h-1.5 bg-brand"
        />
      </div>
      <div className="flex flex-1 items-start justify-center gap-8 px-3.5 pt-5 pb-10 md:px-8">
        <main className="flex min-w-0 max-w-[700px] flex-1 flex-col gap-5 rounded-[18px] border border-surface-border bg-surface px-4 py-6 shadow-entry [--control-height:2.75rem] md:px-9 md:py-8">
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-link">
              {progressText}
            </span>
            <h1
              ref={titleRef}
              tabIndex={-1}
              className="font-heading text-[22px] leading-tight font-semibold outline-none md:text-[26px]"
            >
              {title}
            </h1>
            <p className="text-[15px] leading-normal text-label">{help}</p>
          </div>
          <form
            ref={bodyRef}
            id="passo"
            noValidate
            onSubmit={(event) => void submit(event)}
            className="flex min-w-0 flex-col gap-5"
          >
            {/* Enquanto salva, os campos esperam: o que mudasse se perderia. */}
            <fieldset
              key={step}
              disabled={working !== null}
              className="flex min-w-0 flex-col gap-5"
            >
              {step === 1 && (
                <TypeStep
                  type={type}
                  error={
                    isTried && !type ? 'Escolha o tipo da clínica.' : undefined
                  }
                  onChange={(next) => change({ type: next })}
                />
              )}
              {step === 2 && (
                <>
                  {form.formState.errors.root?.message && (
                    <Notice tone="error">
                      {form.formState.errors.root.message}
                    </Notice>
                  )}
                  <ClinicStep
                    form={form}
                    values={values}
                    saved={saved}
                    postalCodeHint={postalCodeHint}
                    profile={clinic}
                    onLogo={(profile) =>
                      void save(() =>
                        Promise.resolve({
                          ...view,
                          clinic: { ...clinic, logo: profile.logo },
                        }),
                      )
                    }
                  />
                </>
              )}
              {step === 3 && (
                <HoursStep
                  saved={view.week}
                  week={week}
                  onChange={(days) =>
                    change({ week: { ...drafts.week, ...days } })
                  }
                />
              )}
              {step === 4 && (
                <AttendingStep
                  draft={attending}
                  seats={view.seats}
                  errors={errors.attending ?? {}}
                  save={save}
                  refetch={refetch}
                  onChange={(changes) => {
                    clearError('attending', Object.keys(changes));
                    change({ attending: { ...drafts.attending, ...changes } });
                  }}
                />
              )}
              {step === 5 && (
                <ServicesStep
                  type={clinic.type}
                  rows={services}
                  errors={errors}
                  onChange={(rows) => {
                    for (const row of rows) {
                      const before = services.find(
                        ({ key }) => key === row.key,
                      );
                      if (before && before !== row) {
                        clearError(
                          row.key,
                          (['name', 'duration', 'price'] as const).filter(
                            (field) => before[field] !== row[field],
                          ),
                        );
                      }
                    }
                    change({ services: rows });
                  }}
                />
              )}
              {step === 6 && (
                <TeamStep
                  view={view}
                  rows={people}
                  errors={errors}
                  seatsError={isTried ? SHORT_ERROR : undefined}
                  save={save}
                  refetch={refetch}
                  onChange={(rows) => {
                    for (const row of rows) {
                      const before = people.find(({ key }) => key === row.key);
                      if (before && before !== row) {
                        clearError(
                          row.key,
                          (['name', 'email'] as const).filter(
                            (field) => before[field] !== row[field],
                          ),
                        );
                      }
                    }
                    change({ people: rows });
                  }}
                />
              )}
              {step === LAST_STEP && <LinkStep view={view} onGo={goTo} />}
            </fieldset>
          </form>
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-surface-border pt-[18px]">
            {step > 1 && (
              <Button
                variant="secondary"
                disabled={working !== null}
                className="mr-auto max-md:h-11"
                onClick={() => goTo(step - 1)}
              >
                <Icon name="arrowLeft" size={18} strokeWidth={2} />
                Voltar
              </Button>
            )}
            {step === 6 && (
              <Button
                variant="link"
                loading={working === 'skip'}
                disabled={working === 'next'}
                className="px-2.5 text-label max-md:h-11"
                onClick={() =>
                  void skipInvites().then((done) => {
                    if (!done) return;
                    goTo(LAST_STEP);
                    notify.success(
                      'Tudo bem. Você convida a equipe quando quiser, em Administração › Usuários.',
                    );
                  })
                }
              >
                Pular este passo
              </Button>
            )}
            <Button
              type="submit"
              form="passo"
              loading={working === 'next'}
              disabled={working === 'skip'}
              loadingText={
                step === 6 && invites.length > 0 ? 'Enviando...' : 'Salvando...'
              }
              className="h-11 px-[22px] max-sm:flex-1"
            >
              {nextText}
              <Icon name="arrowRight" size={18} strokeWidth={2} />
            </Button>
          </div>
          {!isWide && (
            <Button
              variant="secondary"
              className="max-md:h-11"
              onClick={() => setPreviewOpen(true)}
            >
              <Icon name="phone" size={18} />
              Ver a prévia do link
            </Button>
          )}
        </main>
        {isWide && (
          <aside
            aria-labelledby="previa"
            className="sticky top-5 flex w-[340px] flex-none flex-col gap-2.5"
          >
            <h2 id="previa" className="font-heading text-[15px] font-semibold">
              Prévia do seu link
            </h2>
            {previewCaption}
            <LinkPreview data={preview} />
          </aside>
        )}
      </div>
      {!isWide && (
        <Modal
          open={isPreviewOpen}
          onClose={() => setPreviewOpen(false)}
          title="Prévia do seu link"
          width={400}
        >
          {previewCaption}
          <div className="flex justify-center">
            <LinkPreview data={preview} />
          </div>
        </Modal>
      )}
      {isDirty && (
        <UnsavedGuard
          asking={asking}
          busy={working !== null}
          allowsSamePath
          onDiscard={() => {
            if (asking) void complete();
            setAsking(false);
            setDrafts(emptyDrafts());
            reset(saved);
          }}
          onKeepEditing={() => setAsking(false)}
        />
      )}
    </>
  );
}

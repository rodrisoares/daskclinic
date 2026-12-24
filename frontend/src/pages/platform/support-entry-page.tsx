import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useParams } from 'react-router';
import { z } from 'zod';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { PasswordField, TextareaField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { ChoiceCard, EffectBox } from '@/components/support/support-parts';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { LoadFailure } from '@/components/ui/load-failure';
import { SoonTag } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StepLine } from '@/components/ui/step-list';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useStepFocus } from '@/hooks/use-step-focus';
import { useNow } from '@/hooks/use-now';
import { ApiError } from '@/lib/api/api-error';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { personRole } from '@/lib/platform/clinic-people';
import { clinicKey } from '@/lib/platform/clinics-api';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { clinicPath } from '@/lib/platform/paths';
import { useClinic } from '@/lib/platform/use-platform';
import { joinNames } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { APP_CODE_WRONG } from '@/lib/session/two-factor-messages';
import { activeOwners, entryPeople } from '@/lib/support/entry-people';
import type { EntryPerson } from '@/lib/support/entry-people';
import { ONGOING_KEY, supportApi } from '@/lib/support/support-api';
import { receivers } from '@/lib/support/support-texts';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { ClinicsBreadcrumb } from './breadcrumb';
import { SupportEntryAside } from './support-entry-aside';
import { PeoplePicker } from './support-entry-people';
import { PageIntro } from './platform-parts';

const STEPS = ['Ver como', 'Motivo', 'Confirmar'];
const CONFIRM = 2;
const MAX_REASON = 500;

const base = {
  reason: z.string(),
  by: z.enum(['password', 'code']),
  password: z.string(),
  code: z.string(),
};
const reason = z
  .string()
  .trim()
  .min(1, 'Explique o motivo. Ele vai no aviso para os donos.')
  .max(MAX_REASON, `O motivo vai até ${MAX_REASON} letras.`);
type Values = z.infer<z.ZodObject<typeof base>>;

/** Cada passo confere o que está nele. */
const SCHEMAS: z.ZodType<Values, Values>[] = [
  z.object(base),
  z.object({ ...base, reason }),
  z
    .object({ ...base, reason })
    .superRefine(({ by, password, code }, context) => {
      if (by === 'password' && !password) {
        context.addIssue({
          code: 'custom',
          path: ['password'],
          message: 'Digite a sua senha para entrar.',
        });
      }
      if (by === 'code' && code.length !== 6) {
        context.addIssue({
          code: 'custom',
          path: ['code'],
          message: 'Digite os 6 números do aplicativo de 2FA.',
        });
      }
    }),
];
const EMPTY: Values = { reason: '', by: 'password', password: '', code: '' };

const PROOFS = [
  { value: 'password', label: 'Senha' },
  { value: 'code', label: 'Código do 2FA' },
] as const;

function StepTitle({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
        {title}
      </h2>
      <p className="text-[13px] leading-[1.45] wrap-anywhere text-subtle">
        {children}
      </p>
    </div>
  );
}

function ReasonKinds() {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-label">Motivo</legend>
      <div className="grid grid-cols-1 gap-2 @min-[520px]:grid-cols-2">
        <ChoiceCard name={name} checked={false} disabled onChange={() => {}}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
              Um chamado
              <SoonTag />
            </span>
            <span className="text-xs leading-[1.4]">Escolha o número.</span>
          </span>
        </ChoiceCard>
        <ChoiceCard name={name} checked onChange={() => {}}>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm font-medium">Outro motivo</span>
            <span className="text-xs leading-[1.4] text-subtle">
              Escreva em poucas palavras.
            </span>
          </span>
        </ChoiceCard>
      </div>
    </fieldset>
  );
}

function entryEffects(clinic: ClinicDetail, person: EntryPerson): string[] {
  const owners = activeOwners(clinic).map(({ name }) => name);
  const isOwner = person.role === 'OWNER';
  // "Fernanda Lopes e os donos, Ana Lima e Paulo Andrade, recebem".
  const who =
    owners.length > 1 && !isOwner
      ? `${person.name} e os donos, ${joinNames(owners)}, recebem`
      : receivers(owners, { name: person.name, isOwner });
  return [
    'Começa só para leitura, por 15 minutos, que podem ser renovados.',
    `${who} um aviso no sino agora e ao terminar, com o motivo.`,
    `Cada ação vai para a auditoria da clínica como "Suporte DaskClinic, vendo como ${person.name}" e para a auditoria da plataforma.`,
  ];
}

interface OtherAccess {
  clinicName: string;
  viewedAsName: string;
}

function SupportEntry({ clinic }: { clinic: ClinicDetail }) {
  const now = useNow();
  const client = useQueryClient();
  const { signedIn } = useSession();
  const [step, setStep] = useState(0);
  const [pickedId, setPickedId] = useState('');
  const [other, setOther] = useState<OtherAccess | null>(null);
  const [replacing, setReplacing] = useState(false);
  const form = useZodForm<Values, Values>(SCHEMAS[step], EMPTY);
  const { isSubmitting } = form.formState;
  const values = form.watch();
  const busy = isSubmitting || replacing;

  const people = entryPeople(clinic, now);
  const allowed = people.filter(({ blockedBecause }) => !blockedBecause);
  // Quem foi escolhido pode deixar de poder com a tela aberta.
  const person = pickedId
    ? allowed.find(({ id }) => id === pickedId)
    : allowed[0];
  const shown = person ? step : 0;
  const sectionRef = useStepFocus(shown);

  const enter = async (input: Values, endOther: boolean) => {
    if (!person) return;
    const { by, password, code } = input;
    try {
      signedIn(
        await supportApi.start(clinic.id, {
          memberId: person.id,
          reason: input.reason.trim(),
          ...(by === 'password' ? { password } : { code }),
          ...(endOther && { endOther }),
        }),
      );
    } catch (error) {
      const refusal = error instanceof ApiError ? error.code : '';
      if (refusal === 'SUPPORT_ALREADY_OPEN' && !endOther) {
        setOther((error as ApiError).details as OtherAccess);
        return;
      }
      setOther(null);
      void client.invalidateQueries({ queryKey: ONGOING_KEY });
      if (refusal === 'TWO_FACTOR_CODE_INVALID') {
        form.setError(
          'code',
          { type: 'api', message: APP_CODE_WRONG },
          { shouldFocus: true },
        );
        return;
      }
      if (refusal === 'CONFLICT') {
        void client.invalidateQueries({ queryKey: clinicKey(clinic.id) });
      }
      setPasswordError(form, error);
    }
  };

  const goTo = (next: number) => {
    form.clearErrors();
    setStep(next);
  };

  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-start gap-4 @min-[900px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section
          ref={sectionRef}
          aria-label="Etapas da entrada"
          className="@container flex min-w-0 flex-col gap-[18px] rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
        >
          <StepLine label="Etapas da entrada" steps={STEPS} current={shown} />
          <Form
            form={form}
            className="gap-[18px]"
            onSubmit={(output) => {
              if (!person) return;
              if (shown < CONFIRM) {
                goTo(shown + 1);
                return;
              }
              return enter(output, false);
            }}
          >
            {shown === 0 && (
              <PeoplePicker
                clinicName={clinic.name}
                people={people}
                pickedId={person?.id ?? ''}
                onPick={setPickedId}
              />
            )}
            {shown === 1 && person && (
              <>
                <StepTitle title="Por quê?">
                  {`O motivo vai no aviso para os donos${person.role === 'OWNER' ? '' : ` e para ${person.name}`}, e fica na auditoria.`}
                </StepTitle>
                <ReasonKinds />
                <TextareaField
                  control={form.control}
                  name="reason"
                  label="Explique o motivo"
                  rows={2}
                />
              </>
            )}
            {shown === CONFIRM && person && (
              <>
                <StepTitle title="Confirme que é você">
                  Com a sua senha ou com o código do aplicativo de 2FA.
                </StepTitle>
                <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm leading-[1.4] @min-[480px]:grid-cols-[150px_minmax(0,1fr)] [&>dd]:font-medium [&>dd]:wrap-anywhere [&>dt]:text-subtle">
                  <dt>Clínica</dt>
                  <dd>{clinic.name}</dd>
                  <dt>Ver como</dt>
                  <dd>
                    {person.name} · {personRole(person)}
                  </dd>
                  <dt>Motivo</dt>
                  <dd>{values.reason.trim()}</dd>
                </dl>
                <div className="flex flex-col items-start gap-2.5">
                  <Segmented
                    label="Confirmar com"
                    options={PROOFS}
                    value={values.by}
                    disabled={busy}
                    onChange={(by) => {
                      form.clearErrors();
                      form.setValue('by', by);
                    }}
                  />
                  {values.by === 'password' ? (
                    <PasswordField
                      control={form.control}
                      name="password"
                      label="Sua senha"
                      autoComplete="current-password"
                      className="w-full max-w-[320px]"
                    />
                  ) : (
                    <CodeField
                      control={form.control}
                      name="code"
                      kind="app"
                      label="Código de 6 números"
                      className="w-full max-w-[320px]"
                    />
                  )}
                </div>
                <EffectBox
                  title="Ao entrar"
                  effects={entryEffects(clinic, person)}
                />
              </>
            )}
            <div className="flex flex-wrap justify-between gap-2.5 border-t border-overlay-divider pt-3.5 max-md:[&>*]:h-auto max-md:[&>*]:min-h-12 max-md:[&>*]:py-2 max-md:[&>*]:whitespace-normal">
              {shown === 0 ? (
                <Link
                  to={clinicPath(clinic.id)}
                  className={buttonStyles({ variant: 'secondary' })}
                >
                  Cancelar
                </Link>
              ) : (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => goTo(shown - 1)}
                >
                  <Icon name="arrowLeft" size={16} strokeWidth={2} />
                  Voltar
                </Button>
              )}
              <Button
                // Outro botão a cada passo: o clique duplo não entra sem ler.
                key={shown}
                type="submit"
                className="max-md:flex-1"
                disabled={!person}
                loading={shown === CONFIRM && busy}
                loadingText="Entrando..."
              >
                {shown === CONFIRM && person ? (
                  <>
                    <Icon name="shield" size={16} strokeWidth={2} />
                    Entrar como {person.name}
                  </>
                ) : (
                  'Continuar'
                )}
              </Button>
            </div>
          </Form>
          {values.reason.trim() !== '' && (
            <UnsavedGuard
              asking={false}
              busy={busy}
              onDiscard={() => undefined}
              onKeepEditing={() => undefined}
            />
          )}
        </section>
        <SupportEntryAside
          {...{ clinic, person, now }}
          reason={values.reason}
        />
      </div>
      <ConfirmDialog
        open={other !== null}
        title="Você já tem um acesso de suporte aberto"
        description={
          other &&
          `Ele está aberto em outro aparelho: ${other.clinicName}, vendo como ${other.viewedAsName}. Para entrar aqui, o outro precisa terminar.`
        }
        cancelLabel="Voltar"
        confirmLabel="Encerrar o outro e entrar"
        busy={replacing ? 'confirm' : null}
        onCancel={() => setOther(null)}
        onConfirm={() => {
          if (replacing) return;
          setReplacing(true);
          void enter(form.getValues(), true).finally(() => setReplacing(false));
        }}
      />
    </div>
  );
}

function Loading() {
  return (
    <div className="@container">
      <LoadingLabel />
      <div className="grid grid-cols-1 items-start gap-4 @min-[900px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Skeleton className="h-[560px] rounded-[14px]" />
        <Skeleton className="h-[560px] rounded-[14px]" />
      </div>
    </div>
  );
}

/** Plataforma › Clínicas › uma clínica › Acesso de suporte. */
export function SupportEntryPage() {
  const { clinicId = '' } = useParams();
  const query = useClinic(clinicId);
  const { data, error } = query;
  const isMissing =
    error instanceof ApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_ERROR');
  if (!data && isMissing) return <PlaceholderPage missing />;
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <ClinicsBreadcrumb
        parent={{ label: data?.name ?? 'Clínica', to: clinicPath(clinicId) }}
        current="Acesso de suporte"
      />
      <PageIntro title="Entrar pelo acesso de suporte">
        {data ? `${data.name}. ` : ''}Você vê a clínica como a pessoa escolhida:
        começa só para leitura, por 15 min, que podem ser renovados.
      </PageIntro>
      {data ? (
        <SupportEntry key={data.id} clinic={data} />
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <Loading />
      )}
    </div>
  );
}

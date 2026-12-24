import { useStepFocus } from '@/hooks/use-step-focus';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { z } from 'zod';
import { RadioField, SelectField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { NumberStepperField } from '@/components/form/number-stepper-field';
import { TextField } from '@/components/form/text-fields';
import { BrandMark } from '@/components/brand';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { Notice } from '@/components/ui/notice';
import { SectionCard, SoonTag } from '@/components/ui/section-card';
import { StepList } from '@/components/ui/step-list';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { ApiError } from '@/lib/api/api-error';
import { copyText } from '@/lib/copy-text';
import { formatDate, formatMoney } from '@/lib/format/format';
import { email, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { addDays } from '@/lib/notifications/notification-times';
import {
  CLINIC_TYPES,
  CYCLE_LABELS,
  optionsOf,
} from '@/lib/platform/clinic-texts';
import { clinicsApi } from '@/lib/platform/clinics-api';
import type { ClinicType, ClinicWithLink } from '@/lib/platform/clinics-api';
import { clinicPath, CLINICS_PATH } from '@/lib/platform/paths';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { platformDate, platformDay } from '@/lib/platform/platform-days';
import { CLINICS_KEY } from '@/lib/platform/clinics-api';
import { usePlatformPrices } from '@/lib/platform/use-platform';
import { cyclePrices, seatsText, MAX_SEATS } from '@/lib/plan/plan-prices';
import type { BillingCycle, CyclePrice } from '@/lib/plan/plan-prices';
import { firstNameOf } from '@/lib/session/person';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { useQueryClient } from '@tanstack/react-query';
import { ClinicsBreadcrumb } from './breadcrumb';
import { resendLabel, useResendInvite } from './use-resend-invite';
import { DataRow, EffectList, PageIntro } from './platform-parts';

const STEPS = ['Clínica', 'Dono(a)', 'Vagas, ciclo e desconto', 'Revisar'];
const REVIEW = 3;

const clinicFields = {
  name: requiredText('Escreva o nome da clínica.', 120),
  type: z.string(),
};
const holderFields = {
  holderName: requiredText('Escreva o nome de quem vai ser titular.', 120),
  holderEmail: email(
    'Escreva o e-mail de quem vai ser titular.',
    'Confira o e-mail. Ele precisa ter @ e um domínio, como nome@exemplo.com.',
  ),
};
const seatsProblem = (text: string): string =>
  text === '' || Number(text) < 1
    ? 'Informe quantas vagas: no mínimo 1.'
    : Number(text) > MAX_SEATS
      ? `O máximo é ${MAX_SEATS} vagas.`
      : '';
const planFields = {
  seats: z.string().superRefine((text, context) => {
    const message = seatsProblem(text);
    if (message) context.addIssue({ code: 'custom', message });
  }),
  cycle: z.string(),
};

/** Cada etapa confere os campos dela; a última, todos. */
const loose = {
  name: z.string(),
  type: z.string(),
  holderName: z.string(),
  holderEmail: z.string().nullable(),
  seats: z.string(),
  cycle: z.string(),
};
type Values = {
  name: string;
  type: string;
  holderName: string;
  holderEmail: string;
  seats: string;
  cycle: string;
};
type Output = Omit<Values, 'holderEmail'> & { holderEmail: string | null };
const SCHEMAS = [
  z.object({ ...loose, ...clinicFields }),
  z.object({ ...loose, ...holderFields }),
  z.object({ ...loose, ...planFields }),
  z.object({ ...clinicFields, ...holderFields, ...planFields }),
] as unknown as z.ZodType<Output, Values>[];

const EMPTY: Values = {
  name: '',
  type: 'FACIAL_AND_BODY',
  holderName: '',
  holderEmail: '',
  seats: '1',
  cycle: 'MONTHLY',
};

/** A etapa em que está cada campo, para o que a API recusar. */
const STEP_OF: Record<string, number> = {
  ...{ name: 0, type: 0, holderName: 1, holderEmail: 1, seats: 2, cycle: 2 },
};

function cycleDetail({ cycle, monthlyCents, totalCents }: CyclePrice): string {
  const monthly = `${formatMoney(monthlyCents)} por mês`;
  if (cycle === 'MONTHLY') return monthly;
  return `${monthly}, ${formatMoney(totalCents)} ${cycle === 'ANNUAL' ? 'por ano' : 'a cada 6 meses'}`;
}

const cycleTitle = ({ cycle, discountPct }: CyclePrice) =>
  CYCLE_LABELS[cycle] + (discountPct > 0 ? ` · ${discountPct}% a menos` : '');

function StepIntro({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
        {title}
      </h2>
      <p className="text-sm leading-[1.45] text-subtle">{children}</p>
    </div>
  );
}

function InvitePreview({
  values: { name, holderName, holderEmail },
  expiresOn,
}: {
  values: Values;
  expiresOn: string;
}) {
  const clinicName = name.trim() || 'nome da clínica';
  const first = firstNameOf(holderName.trim()) || 'nome';
  return (
    <section
      aria-label="Prévia do convite"
      className="flex flex-col gap-3 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
    >
      <h2 className="font-heading text-[17px] leading-[1.3] font-semibold">
        Prévia do e-mail
      </h2>
      <dl className="flex flex-col gap-1 text-[13px] leading-[1.45] wrap-anywhere">
        <div>
          <dt className="inline text-subtle">Para: </dt>
          <dd className="inline">
            {holderEmail.trim() || 'e-mail do convite'}
          </dd>
        </div>
        <div>
          <dt className="inline text-subtle">Assunto: </dt>
          <dd className="inline font-medium">
            Sua clínica na DaskClinic: {clinicName}
          </dd>
        </div>
      </dl>
      <div className="flex flex-col items-start gap-3 rounded-xl border border-surface-border bg-surface-raised p-4 text-sm leading-normal wrap-anywhere">
        <BrandMark />
        <p>Olá, {first}.</p>
        <p>
          A equipe da DaskClinic criou a clínica{' '}
          <strong className="font-semibold">{clinicName}</strong> para você.
          Crie a sua conta para começar o teste grátis de 7 dias, com todos os
          recursos.
        </p>
        <span
          aria-hidden="true"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-foreground"
        >
          Criar minha conta
        </span>
        <p className="text-[13px] text-subtle">
          O convite vale até {formatDate(expiresOn)}. Se não foi você que pediu,
          ignore este e-mail.
        </p>
      </div>
      <p className="text-[13px] leading-[1.45] text-subtle">
        Quem já tem conta na DaskClinic lê "Entre com a sua conta" no lugar de
        "Crie a sua conta".
      </p>
    </section>
  );
}

const HOW_IT_WORKS = [
  'A pessoa recebe o convite e cria a conta com a senha dela.',
  'Começa o teste de 7 dias, com tudo liberado.',
  'Antes do fim do teste, ela assina em Meu plano, no ciclo escolhido aqui.',
  'Se o teste acabar sem pagamento, a clínica vai para somente leitura.',
];

function CreatedClinic({
  created,
  summary,
  onLink,
  onAgain,
}: {
  created: ClinicWithLink;
  summary: { label: string; value: string }[];
  onLink: (next: ClinicWithLink) => void;
  onAgain: () => void;
}) {
  const id = useId();
  const notify = useNotify();
  const { clinic, inviteLink } = created;
  const { resend, working, left } = useResendInvite(clinic);
  const [showLink, setShowLink] = useState(false);
  const { holderInvite, name } = clinic;
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-4 rounded-[14px] border border-surface-border bg-surface px-4 py-5 md:px-6"
    >
      <div role="status" className="flex items-start gap-3">
        <span className="flex size-10 flex-none items-center justify-center rounded-full bg-tag-success-bg text-tag-success-text">
          <Icon name="check" size={22} strokeWidth={2} />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <h2
            id={id}
            className="font-heading text-xl leading-tight font-semibold wrap-anywhere"
          >
            {name} criada
          </h2>
          {holderInvite && (
            <p className="text-sm leading-normal wrap-anywhere text-label">
              O convite foi para {holderInvite.email} e vale até{' '}
              {platformDate(holderInvite.expiresAt)}. O teste de 7 dias começa
              quando {holderInvite.name} aceitar.
            </p>
          )}
        </div>
      </div>
      <dl className="flex flex-col">
        {summary.map(({ label, value }) => (
          <DataRow key={label} label={label}>
            {value}
          </DataRow>
        ))}
      </dl>
      <Notice>
        Enquanto o convite não é aceito, a clínica aparece na lista como "Em
        teste", com a marca "convite pendente". Dá para reenviar o convite na
        página da clínica.
      </Notice>
      {showLink && (
        <label className="flex flex-col gap-1.5 text-sm font-medium text-label">
          Link do convite
          <input
            readOnly
            value={inviteLink}
            onFocus={(event) => event.target.select()}
            className="h-10 w-full rounded-lg border border-input-border bg-surface-raised px-3 text-sm font-normal text-foreground"
          />
        </label>
      )}
      <div className="flex flex-wrap gap-2.5 max-md:flex-col max-md:[&>*]:h-12">
        <Link to={CLINICS_PATH} className={buttonStyles()}>
          Ver na lista de clínicas
        </Link>
        <Button
          variant="secondary"
          loading={working}
          disabled={left > 0}
          onClick={() => void resend().then((next) => next && onLink(next))}
        >
          {resendLabel(left)}
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            void copyText(inviteLink).then((copied) => {
              if (copied) notify.success('Link do convite copiado.');
              else {
                setShowLink(true);
                notify.error(
                  'O navegador não deixou copiar. Selecione o link na tela e copie.',
                );
              }
            })
          }
        >
          <Icon name="copy" strokeWidth={2} />
          Copiar o link do convite
        </Button>
        <Link
          to={clinicPath(clinic.id)}
          className={buttonStyles({ variant: 'link' })}
        >
          Abrir a clínica
        </Link>
        <Button variant="link" onClick={onAgain}>
          Criar outra clínica
        </Button>
      </div>
    </section>
  );
}

function NewClinic({ onAgain }: { onAgain: () => void }) {
  const client = useQueryClient();
  const now = useNow();
  const prices = usePlatformPrices();
  const [step, setStep] = useState(0);
  const sectionRef = useStepFocus(step);
  const [created, setCreated] = useState<ClinicWithLink | null>(null);
  const form = useZodForm<Values, Output>(SCHEMAS[step], EMPTY);
  const { isDirty, isSubmitting } = form.formState;
  const values = form.watch();
  const expiresOn = addDays(platformDay(now), 7);

  const seats = seatsProblem(values.seats) ? 1 : Number(values.seats);
  const table = prices.data?.current;
  const options = table && cyclePrices(table, seats);
  const chosen = options?.find(({ cycle }) => cycle === values.cycle);
  const next = prices.data?.change?.table;
  const nextStarts = next && platformDay(next.validFrom);
  const showsNext = next && nextStarts && nextStarts > platformDay(now);

  const summary = [
    {
      label: 'Clínica',
      value: `${values.name.trim()} · ${CLINIC_TYPES[values.type as ClinicType]}`,
      step: 0,
    },
    {
      label: 'Dono(a)',
      value: `${values.holderName.trim()} · ${values.holderEmail.trim()}`,
      step: 1,
    },
    {
      label: 'Vagas',
      value:
        seats === 1
          ? '1 vaga, já no valor base'
          : `${seatsText(seats)}: 1 no valor base + ${seats - 1} a mais`,
      step: 2,
    },
    {
      label: 'Ciclo',
      value:
        CYCLE_LABELS[values.cycle as BillingCycle] +
        (chosen ? ` · ${cycleDetail(chosen)}` : ''),
      step: 2,
    },
  ];
  const first = firstNameOf(values.holderName.trim()) || 'A pessoa';

  const submit = async (output: Output) => {
    if (step < REVIEW) {
      setStep(step + 1);
      return;
    }
    try {
      const answer = await clinicsApi.create({
        name: output.name,
        type: output.type as ClinicType,
        holderName: output.holderName,
        holderEmail: output.holderEmail ?? '',
        seats: Number(output.seats),
        cycle: output.cycle as BillingCycle,
      });
      void client.invalidateQueries({ queryKey: CLINICS_KEY });
      setCreated(answer);
    } catch (error) {
      if (error instanceof ApiError) {
        const steps = Object.keys(error.fields).flatMap((path) =>
          path in STEP_OF ? [STEP_OF[path]] : [],
        );
        // O campo recusado aparece na etapa dele.
        if (steps.length > 0) setStep(Math.min(...steps));
      }
      setFormApiError(form, error);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 @min-[900px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      {created ? (
        <CreatedClinic
          created={created}
          summary={summary}
          onLink={setCreated}
          onAgain={onAgain}
        />
      ) : (
        <section
          ref={sectionRef}
          aria-label="Dados da nova clínica"
          className="flex min-w-0 flex-col gap-5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-6 md:py-5"
        >
          <StepList
            label="Etapas para criar a clínica"
            steps={STEPS}
            current={step}
          />
          <Form form={form} onSubmit={submit}>
            {step === 0 && (
              <>
                <StepIntro title="A clínica">
                  O nome aparece no menu, nas mensagens e no link público. Quem
                  é dono pode mudar depois.
                </StepIntro>
                <TextField
                  control={form.control}
                  name="name"
                  label="Nome da clínica"
                  autoComplete="off"
                  maxLength={120}
                />
                <SelectField
                  control={form.control}
                  name="type"
                  label="Tipo"
                  options={optionsOf(CLINIC_TYPES)}
                  hint="Ajusta os serviços de exemplo que a clínica recebe no começo."
                />
              </>
            )}
            {step === 1 && (
              <>
                <StepIntro title="Dono(a) da clínica">
                  A pessoa vira titular: é quem assina, paga e pode cancelar.
                  Depois, convida a equipe.
                </StepIntro>
                <TextField
                  control={form.control}
                  name="holderName"
                  label="Nome"
                  autoComplete="off"
                  maxLength={120}
                />
                <TextField
                  control={form.control}
                  name="holderEmail"
                  type="email"
                  label="E-mail"
                  autoComplete="off"
                  hint="O convite vai para este e-mail e vale 7 dias."
                />
              </>
            )}
            {step === 2 && (
              <>
                <StepIntro title="Vagas, ciclo e desconto">
                  {table
                    ? `Valores da Tabela ${table.number}: ${formatMoney(table.baseMonthlyCents)} por mês com 1 vaga. Cada vaga a mais soma ${formatMoney(table.seatMonthlyCents)} por mês, sem desconto de ciclo: o desconto vale só para o valor base.`
                    : 'O valor base já inclui 1 vaga. O desconto do ciclo vale só para ele.'}
                </StepIntro>
                {!table && prices.isError && (
                  <Notice tone="error">
                    Os valores não carregaram. Dá para continuar sem eles.{' '}
                    <button
                      type="button"
                      className="font-medium underline"
                      onClick={() => void prices.refetch()}
                    >
                      Tentar de novo
                    </button>
                  </Notice>
                )}
                <NumberStepperField
                  control={form.control}
                  name="seats"
                  label="Vagas"
                  min={1}
                  max={MAX_SEATS}
                  unit={(value) => (value === 1 ? 'vaga' : 'vagas')}
                  labels={{
                    group: 'Quantidade de vagas',
                    less: 'Uma vaga a menos',
                    more: 'Uma vaga a mais',
                  }}
                  invalidMessage={seatsProblem(values.seats)}
                  hint={`${
                    seats === 1
                      ? 'Já vem no valor base.'
                      : `1 no valor base + ${seats - 1} a mais${table ? `, de ${formatMoney(table.seatMonthlyCents)} por mês cada` : ''}.`
                  } Quem atende ocupa uma vaga: profissionais e donos que atendem. A recepção não ocupa. Mínimo 1; quem é titular muda depois em Meu plano.`}
                />
                <RadioField
                  control={form.control}
                  name="cycle"
                  label="Ciclo da assinatura"
                  options={
                    options
                      ? options.map((option) => ({
                          value: option.cycle,
                          label: cycleTitle(option),
                          detail: cycleDetail(option),
                        }))
                      : optionsOf(CYCLE_LABELS)
                  }
                />
                {showsNext && (
                  <Notice>
                    Clínicas criadas a partir de {formatDate(nextStarts)} já
                    entram na Tabela {next.number}:{' '}
                    {formatMoney(next.baseMonthlyCents)} +{' '}
                    {formatMoney(next.seatMonthlyCents)} por vaga a mais.
                  </Notice>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm">
                  <span className="flex min-w-0 flex-1 basis-52 flex-col gap-0.5">
                    <strong className="font-semibold">
                      Dar um desconto a esta clínica
                    </strong>
                    <span className="text-[13px] text-subtle">
                      Opcional. Aparece na fatura e no Meu plano.
                    </span>
                  </span>
                  <SoonTag />
                </div>
              </>
            )}
            {step === REVIEW && (
              <>
                <StepIntro title="Revisar e enviar">
                  Confira antes de enviar. Depois, só quem é dono muda os dados
                  da clínica.
                </StepIntro>
                <dl className="flex flex-col">
                  {summary.map(({ label, value, step: at }) => (
                    <div
                      key={label}
                      className="flex items-start gap-3 border-b border-overlay-divider py-2.5 text-sm leading-[1.45]"
                    >
                      <dt className="w-[84px] flex-none text-[13px] text-subtle">
                        {label}
                      </dt>
                      <dd className="min-w-0 flex-1 wrap-anywhere">{value}</dd>
                      <dd className="flex-none">
                        <button
                          type="button"
                          onClick={() => setStep(at)}
                          className="min-h-6 text-sm font-medium text-link underline hover:no-underline"
                        >
                          Mudar<span className="sr-only"> {label}</span>
                        </button>
                      </dd>
                    </div>
                  ))}
                </dl>
                <EffectList
                  title="Ao enviar"
                  effects={[
                    `${first} recebe o convite por e-mail. Ele vale 7 dias, até ${formatDate(expiresOn).slice(0, 5)}, e pode ser reenviado.`,
                    `O teste de 7 dias começa quando ${first === 'A pessoa' ? 'a pessoa' : first} aceitar o convite.`,
                    'A criação fica na auditoria da plataforma.',
                  ]}
                />
              </>
            )}
            <div className="flex flex-wrap justify-between gap-2.5 border-t border-overlay-divider pt-4 max-md:[&>*]:h-12 max-md:[&>*]:flex-1">
              {step === 0 ? (
                <Link
                  to={CLINICS_PATH}
                  className={buttonStyles({ variant: 'secondary' })}
                >
                  Cancelar
                </Link>
              ) : (
                <Button
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={() => setStep(step - 1)}
                >
                  Voltar
                </Button>
              )}
              <Button
                // Outro botão a cada etapa: o clique duplo não envia sem revisar.
                key={step}
                type="submit"
                loading={step === REVIEW && isSubmitting}
                loadingText="Criando..."
              >
                {step === REVIEW ? 'Criar e enviar o convite' : 'Continuar'}
              </Button>
            </div>
          </Form>
          {isDirty && (
            <UnsavedGuard
              asking={false}
              busy={isSubmitting}
              onDiscard={() => undefined}
              onKeepEditing={() => undefined}
            />
          )}
        </section>
      )}
      <aside aria-label="Sobre o convite" className="flex flex-col gap-4">
        <InvitePreview values={values} expiresOn={expiresOn} />
        <SectionCard title="Como funciona">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-normal">
            {HOW_IT_WORKS.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ol>
        </SectionCard>
      </aside>
    </div>
  );
}

/** Plataforma › Clínicas › Nova clínica. Só do super admin. */
export function NewClinicPage() {
  const isSuperAdmin = useIsSuperAdmin();
  const [round, setRound] = useState(0);
  if (!isSuperAdmin) return <PlaceholderPage missing />;
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <ClinicsBreadcrumb current="Nova clínica" />
      <PageIntro title="Nova clínica">
        Cria a clínica e convida por e-mail quem vai ser titular. O teste de 7
        dias começa quando a pessoa aceitar o convite.
      </PageIntro>
      <NewClinic key={round} onAgain={() => setRound(round + 1)} />
    </div>
  );
}

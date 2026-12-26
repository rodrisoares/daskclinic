import { useEffect, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { useNavigate, useParams } from 'react-router';
import { AffixField } from '@/components/form/affix-field';
import { SelectField, SwitchField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import {
  MoneyField,
  TextareaField,
  TextField,
} from '@/components/form/text-fields';
import type { IconName } from '@/components/icon';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { SoonLink } from '@/components/soon-link';
import { Notice } from '@/components/ui/notice';
import { SectionCard, SoonText } from '@/components/ui/section-card';
import { Segmented } from '@/components/ui/segmented';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { useDialog } from '@/hooks/use-dialog';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import { formatDate, onlyDigits } from '@/lib/format/format';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { clockTime } from '@/lib/notifications/notification-times';
import { newPerformers, performersDraft } from '@/lib/services/performers';
import type { PerformersDraft } from '@/lib/services/performers';
import { servicePath, SERVICES_PATH } from '@/lib/services/paths';
import {
  missingText,
  newServiceDraft,
  newValues,
  serviceDraft,
  serviceSchema,
  toFields,
  toValues,
  waitEnd,
} from '@/lib/services/service-draft';
import type { ServiceValues } from '@/lib/services/service-draft';
import {
  CONSULTATION_KINDS,
  KINDS,
  usageText,
} from '@/lib/services/service-texts';
import { servicesApi } from '@/lib/services/services-api';
import type {
  ConsultationKind,
  ProtocolStep,
  ServiceCategory,
  ServiceKind,
  ServicePerformer,
  ServiceProfessional,
  ServiceView,
} from '@/lib/services/services-api';
import {
  useService,
  useServiceActions,
  useServices,
} from '@/lib/services/use-services';
import { joinNames } from '@/lib/session/person';
import { useReadOnly } from '@/lib/subscription/read-only';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { PerformersCard } from './performers-card';
import { ProtocolCard } from './protocol-card';
import { ProtocolDialog } from './protocol-dialog';
import { AgendaTimeBar, ServiceColorPicker } from './service-parts';
import { VersionDialog } from './version-dialog';

const PARENT = { label: 'Serviços', to: SERVICES_PATH };
const options = <Value extends string>(texts: Record<Value, string>) =>
  (Object.entries(texts) as [Value, string][]).map(([value, label]) => ({
    value,
    label,
  }));

/** Só números, sem zeros na frente, com até 3 casas. */
const cleanNumber = (typed: string) =>
  onlyDigits(typed)
    .replace(/^0+(?=\d)/, '')
    .slice(0, 3);
const NUMBER = { inputMode: 'numeric', clean: cleanNumber } as const;

/** O que o serviço ainda vai ter, no lugar de cada um. */
const SOON: Record<
  'health' | 'supplies',
  { icon: IconName; title: string; subtitle: string }[]
> = {
  health: [
    {
      icon: 'document',
      title: 'Termo de consentimento',
      subtitle:
        'Assinado antes do atendimento: na tela, no modo paciente, pelo link ou no papel.',
    },
    {
      icon: 'shieldAlert',
      title: 'Contraindicações',
      subtitle: 'Respostas da anamnese que geram alerta para este serviço.',
    },
    {
      icon: 'message',
      title: 'Pós-atendimento',
      subtitle:
        'Quem fez este serviço entra na fila de pós-atendimento, com a mensagem pronta.',
    },
  ],
  supplies: [
    {
      icon: 'box',
      title: 'Insumos',
      subtitle:
        'Ao finalizar o atendimento, o estoque dá baixa nestas quantidades. A profissional pode ajustar na hora.',
    },
  ],
};

const SoonCards = ({ of }: { of: keyof typeof SOON }) =>
  SOON[of].map((card) => (
    <SectionCard key={card.title} {...card} soon>
      <SoonText />
    </SectionCard>
  ));

function ServiceForm({
  service,
  categories,
  professionals,
  timeZone,
}: {
  /** `null`: um serviço novo. */
  service: ServiceView | null;
  categories: ServiceCategory[];
  /** Quem tem agenda agora. */
  professionals: ServiceProfessional[];
  timeZone: string;
}) {
  const notify = useNotify();
  const navigate = useNavigate();
  const { saveService } = useServiceActions();
  const { isReadOnly } = useReadOnly();
  const start = () =>
    service ? toValues(service) : newValues(categories[0]?.id ?? '');
  const form = useZodForm<ServiceValues, ServiceValues>(serviceSchema, start());
  const { control, reset, setValue } = form;
  // Sem ler os campos mexidos, o `keepDirtyValues` não sabe quais são.
  void form.formState.dirtyFields;
  const values = useWatch({ control }) as ServiceValues;
  const { kind, consultationKind, isActive, showOnline } = values;
  /** Os passos do serviço novo, que vão junto com a criação. */
  const [newSteps, setNewSteps] = useState<ProtocolStep[]>([]);
  const [performers, setPerformers] = useState<PerformersDraft>({});
  const protocolDialog = useDialog<{ startAdding: boolean }>();
  const versionDialog = useDialog<ServicePerformer>();
  /** Depois de mexer na chave do link, o tipo não a muda mais. */
  const choseLink = useRef(false);
  /** Como a chave do link estava antes de inativar. */
  const linkBefore = useRef(showOnline);

  // O que outra aba salvou aparece nos campos em que a pessoa não mexeu.
  useEffect(() => {
    if (!service) return;
    reset(toValues(service), {
      keepDirtyValues: true,
      keepErrors: true,
      keepIsSubmitted: true,
    });
  }, [reset, service]);

  const set = <Name extends keyof ServiceValues>(
    name: Name,
    value: ServiceValues[Name],
  ) =>
    setValue(name, value as never, {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });

  /** Num serviço novo, só a avaliação já começa no link. */
  const pickType = (
    nextKind: ServiceKind,
    nextConsultation: ConsultationKind,
  ) => {
    set('kind', nextKind);
    set('consultationKind', nextConsultation);
    if (service || choseLink.current) return;
    const online =
      nextKind === 'CONSULTATION' && nextConsultation === 'EVALUATION';
    if (isActive) set('showOnline', online);
    else linkBefore.current = online;
  };
  // Um serviço inativo nunca aparece no link.
  const pickActive = (next: boolean) => {
    if (!next) linkBefore.current = showOnline;
    set('showOnline', next && linkBefore.current);
  };

  const steps = service ? (service.protocol?.steps ?? []) : newSteps;
  const people = performersDraft(
    service?.professionals ?? newPerformers(professionals),
    performers,
    waitEnd(values),
  );
  const draft = service
    ? serviceDraft(service, values, categories, people)
    : newServiceDraft(values, newSteps.length, categories, people);
  const isDirty = service
    ? draft.rows.length > 0
    : form.formState.isDirty ||
      newSteps.length > 0 ||
      people.performing.length > 0;

  const discard = () => {
    reset(start());
    setNewSteps([]);
    setPerformers({});
    choseLink.current = false;
    linkBefore.current = service?.showOnline ?? false;
  };

  const review = () =>
    new Promise<boolean>((resolve) => {
      void form.handleSubmit(
        () => resolve(true),
        () => resolve(false),
      )();
    });

  const saveAll = async (): Promise<boolean> => {
    try {
      if (service) {
        const { changes } = serviceDraft(service, values, categories, people);
        const next = await saveService(() =>
          servicesApi.save(service.id, changes),
        );
        reset(toValues(next));
        setPerformers({});
        linkBefore.current = next.showOnline;
      } else {
        const next = await saveService(() =>
          servicesApi.create({
            ...toFields(values),
            ...(kind === 'PROCEDURE' &&
              newSteps.length > 0 && {
                protocolSteps: newSteps.map(({ text }) => ({ text })),
              }),
            ...(people.changes.length > 0 && { professionals: people.changes }),
          }),
        );
        // O Voltar não pode cair num formulário já usado.
        void navigate(servicePath(next.id), { replace: true });
      }
      return true;
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      if (Object.keys(fields).length === 0) throw error;
      setFormApiError(form, error);
      return false;
    }
  };

  /** Quem recebe o aviso quando o protocolo muda: quem salva fica de fora. */
  const noticed = (service?.professionals ?? [])
    .filter(({ version, isMe }) => version && !isMe)
    .map(({ displayName }) => displayName);
  const pageGuard = isDirty && (
    <UnsavedGuard
      asking={false}
      busy={false}
      onDiscard={discard}
      onKeepEditing={() => undefined}
    />
  );
  const dateOf = (at: string) => formatDate(clockTime(at, timeZone));

  const saveProtocol = async (next: ProtocolStep[]) => {
    if (service) {
      await saveService(() => servicesApi.saveProtocol(service.id, next));
      notify.success(
        noticed.length > 0 && next.length > 0
          ? `Protocolo salvo. ${joinNames(noticed)} ${noticed.length === 1 ? 'recebe' : 'recebem'} o aviso para conferir a versão própria.`
          : 'Protocolo salvo. A mudança fica na auditoria.',
      );
    } else {
      setNewSteps(next);
      notify.success(
        'Protocolo pronto. Ele é salvo quando você criar o serviço.',
      );
    }
    protocolDialog.props.onClose();
  };

  const isConsultation = kind === 'CONSULTATION';
  const updatedBy = service?.protocol?.updatedByName;
  const updated = service?.protocol
    ? `Atualizado em ${dateOf(service.protocol.updatedAt)}${updatedBy ? ` por ${updatedBy}` : ''}`
    : '';

  return (
    <>
      <Form form={form} onSubmit={() => undefined}>
        <SectionCard icon="list" title="O básico">
          <fieldset
            disabled={isReadOnly}
            className="flex min-w-0 flex-col gap-3.5"
          >
            <div className="flex flex-wrap gap-4">
              <div className="flex min-w-0 flex-col items-start gap-1.5">
                <span className="text-sm font-medium text-label">Tipo</span>
                <Segmented
                  label="Tipo de serviço"
                  options={options(KINDS)}
                  value={kind}
                  onChange={(next) => pickType(next, consultationKind)}
                />
              </div>
              {isConsultation && (
                <div className="flex min-w-0 flex-col items-start gap-1.5">
                  <span className="text-sm font-medium text-label">
                    Que consulta
                  </span>
                  <Segmented
                    label="Tipo de consulta"
                    options={options(CONSULTATION_KINDS)}
                    value={consultationKind}
                    onChange={(next) => pickType(kind, next)}
                  />
                </div>
              )}
            </div>
            {isConsultation && consultationKind === 'RETURN' && (
              <Notice>
                Um retorno pode ficar ligado ao procedimento de origem e ter
                valor zero. Ele entra na lista de retornos a contatar.
              </Notice>
            )}
            {isConsultation && consultationKind === 'EVALUATION' && (
              <Notice>
                A cobrança da avaliação segue a regra de{' '}
                <SoonLink className="font-semibold text-current">
                  Pagamentos
                </SoonLink>
                .
              </Notice>
            )}
            <div className="grid min-w-0 gap-3.5 md:grid-cols-2">
              <TextField
                control={control}
                name="name"
                label="Nome"
                autoComplete="off"
              />
              <SelectField
                control={control}
                name="categoryId"
                label="Categoria"
                options={categories.map(({ id, name }) => ({
                  value: id,
                  label: name,
                }))}
                hint="Escolhe a ficha de avaliação e de evolução do atendimento."
              />
              <AffixField
                control={control}
                name="durationMinutes"
                label="Duração padrão"
                suffix="min"
                {...NUMBER}
              />
              <MoneyField
                control={control}
                name="priceCents"
                label="Preço padrão"
                hint="Pode ser mudado na hora de cobrar."
              />
            </div>
            <ServiceColorPicker control={control} />
            <div className="border-t border-overlay-divider pt-2.5">
              <SwitchField
                control={control}
                name="isActive"
                label="Serviço ativo"
                hint="Inativo, ele some dos novos agendamentos, do link e dos orçamentos novos. Nunca é excluído."
                switchFirst
                onToggle={pickActive}
              />
            </div>
            {service?.isActive && !isActive && (
              <Notice tone="warning">{usageText(service.usage)}</Notice>
            )}
          </fieldset>
        </SectionCard>
        <PerformersCard
          draft={people}
          defaults={values}
          readOnly={isReadOnly}
          onChange={({ id }, next) =>
            setPerformers((before) => ({ ...before, [id]: next }))
          }
        />
        <SectionCard icon="calendar" title="Tempo na agenda">
          <fieldset
            disabled={isReadOnly}
            className="grid min-w-0 gap-3.5 md:grid-cols-3"
          >
            <AffixField
              control={control}
              name="prepMinutes"
              label="Preparo depois"
              suffix="min"
              hint="Bloqueia a sala depois."
              {...NUMBER}
            />
            <AffixField
              control={control}
              name="waitStartMinutes"
              label="Espera começa no"
              suffix="min"
              placeholder="—"
              hint="Opcional."
              {...NUMBER}
            />
            <AffixField
              control={control}
              name="waitDurationMinutes"
              label="Espera dura"
              suffix="min"
              placeholder="—"
              hint="A profissional fica livre."
              {...NUMBER}
            />
          </fieldset>
          <AgendaTimeBar {...values} />
        </SectionCard>
        <SectionCard icon="globe" title="No link público">
          <fieldset
            disabled={isReadOnly}
            className="flex min-w-0 flex-col gap-1.5"
          >
            <SwitchField
              control={control}
              name="showOnline"
              label="Aparece no link público"
              hint={
                isActive
                  ? 'Por padrão, só as avaliações aparecem online. Liberar um procedimento deixa a paciente marcá-lo direto.'
                  : 'Um serviço inativo não aparece no link.'
              }
              disabled={!isActive || undefined}
              switchFirst
              onToggle={() => {
                choseLink.current = true;
              }}
            />
            <SwitchField
              control={control}
              name="showPriceOnline"
              label="Mostrar o preço no link"
              hint={
                !showOnline
                  ? 'Só vale quando o serviço aparece no link.'
                  : values.showPriceOnline
                    ? 'A paciente vê o preço antes de marcar.'
                    : 'O link mostra "valor na avaliação" no lugar do preço.'
              }
              switchFirst
            />
          </fieldset>
        </SectionCard>
        <SectionCard icon="document" title="Retorno e sessões">
          <fieldset
            disabled={isReadOnly}
            className="grid min-w-0 gap-3.5 md:grid-cols-2"
          >
            <AffixField
              control={control}
              name="returnAfterDays"
              label="Prazo de retorno"
              suffix="dias"
              placeholder="—"
              hint="Alimenta a lista de retornos a contatar."
              {...NUMBER}
            />
            <AffixField
              control={control}
              name="suggestedSessions"
              label="Sessões sugeridas"
              placeholder="—"
              hint="Vai para o plano sugerido e o orçamento."
              {...NUMBER}
            />
          </fieldset>
        </SectionCard>
        <SoonCards of="health" />
        <SectionCard icon="message" title="Orientações para a paciente">
          <fieldset
            disabled={isReadOnly}
            className="flex min-w-0 flex-col gap-3.5"
          >
            <TextareaField
              control={control}
              name="preInstructions"
              label="Antes do procedimento"
            />
            <TextareaField
              control={control}
              name="postInstructions"
              label="Depois do procedimento"
            />
            <span className="text-xs leading-[1.4] text-subtle">
              Aparecem no link do agendamento e podem ir pelo WhatsApp, pelo
              modelo de mensagem &quot;Orientações&quot;.
            </span>
          </fieldset>
        </SectionCard>
        {!isConsultation && (
          <ProtocolCard
            steps={steps}
            updated={updated}
            locked={
              service?.kind === 'CONSULTATION'
                ? 'Salve a mudança de tipo para escrever o protocolo.'
                : ''
            }
            onEdit={(startAdding) => protocolDialog.show({ startAdding })}
            people={(service?.professionals ?? []).filter(
              ({ performs }) => performs,
            )}
            dateOf={dateOf}
            onOpenVersion={versionDialog.show}
          />
        )}
        <SoonCards of="supplies" />
      </Form>
      {protocolDialog.target && (
        <ProtocolDialog
          key={protocolDialog.round}
          {...protocolDialog.props}
          serviceName={service?.name ?? (values.name.trim() || 'Serviço novo')}
          steps={steps}
          startAdding={protocolDialog.target.startAdding}
          footnote={
            !service
              ? 'O protocolo é salvo junto com o serviço, quando você criar.'
              : noticed.length > 0
                ? `Ao salvar, ${joinNames(noticed)}, com versão própria, ${noticed.length === 1 ? 'recebe' : 'recebem'} um aviso no sino para conferir a sua. Toda mudança fica na auditoria.`
                : 'Toda mudança fica na auditoria.'
          }
          onSave={saveProtocol}
          onSame={() => {
            protocolDialog.props.onClose();
            notify.info('Nada mudou no protocolo.');
          }}
          pageGuard={pageGuard}
        />
      )}
      {service?.protocol && versionDialog.target?.version && (
        <VersionDialog
          key={`versao-${versionDialog.round}`}
          {...versionDialog.props}
          serviceName={service.name}
          person={versionDialog.target}
          version={versionDialog.target.version}
          clinic={service.protocol}
          dateOf={dateOf}
          onSave={async (next, seenAt) => {
            const { id, displayName } = versionDialog.target!;
            await saveService(() =>
              servicesApi.saveVersion(service.id, id, next, seenAt),
            );
            notify.success(
              `Versão de ${displayName} salva. A mudança fica na auditoria.`,
            );
            versionDialog.props.onClose();
          }}
          onSame={() => {
            versionDialog.props.onClose();
            notify.info('Nada mudou na versão.');
          }}
          pageGuard={pageGuard}
        />
      )}
      {(service || !isReadOnly) && (
        <SaveChanges
          changes={draft.rows}
          effects={draft.effects}
          acknowledge=""
          blocked={missingText(values) || people.blocked}
          dirty={isDirty}
          paused={protocolDialog.props.open || versionDialog.props.open}
          creating={
            service
              ? undefined
              : {
                  status: 'Serviço novo, ainda não salvo',
                  title: 'Antes de criar, confira',
                }
          }
          onReview={review}
          onSave={saveAll}
          savedMessage={
            service
              ? 'Serviço salvo. A mudança fica na auditoria, com o antes e o depois.'
              : 'Serviço criado.'
          }
          onDiscard={discard}
        />
      )}
    </>
  );
}

const SKELETON = {
  mobile: [769, 716, 505, 216, 289, 156, 130, 130, 382, 322, 149],
  desktop: [531, 458, 268, 185, 173, 115, 115, 115, 351, 265, 115],
};

function EditServicePage({ id, timeZone }: { id: string; timeZone: string }) {
  const service = useService(id);
  const list = useServices();
  const { error } = service;
  const isMissing =
    error instanceof ApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_ERROR');
  if (!service.data && isMissing) return <PlaceholderPage missing />;
  const query = {
    data:
      service.data && list.data
        ? {
            service: service.data,
            categories: list.data.categories,
            professionals: list.data.professionals,
          }
        : undefined,
    isError: service.isError || list.isError,
    error: service.error ?? list.error,
    isFetching: service.isFetching || list.isFetching,
    refetch: () => Promise.all([service.refetch(), list.refetch()]),
  };
  return (
    <SettingsPage
      title={service.data?.name ?? 'Serviço'}
      parent={PARENT}
      description="Cada opção diz onde aparece. Antes de salvar, você vê o que muda e o que continua como está."
      query={query}
      skeleton={SKELETON}
    >
      {(view) => <ServiceForm {...view} timeZone={timeZone} />}
    </SettingsPage>
  );
}

function CreateServicePage({ timeZone }: { timeZone: string }) {
  const query = useServices();
  return (
    <SettingsPage
      title="Novo serviço"
      parent={PARENT}
      description="Preencha o básico e marque quem realiza; o resto é opcional e pode ficar para depois."
      query={query}
      skeleton={SKELETON}
    >
      {({ categories, professionals }) => (
        <ServiceForm
          service={null}
          professionals={professionals}
          categories={categories}
          timeZone={timeZone}
        />
      )}
    </SettingsPage>
  );
}

/** Configurações › Serviços › Novo serviço. */
export function NewServicePage() {
  return (
    <OwnersOnly>
      {({ timezone }) => <CreateServicePage timeZone={timezone} />}
    </OwnersOnly>
  );
}

/** Configurações › Serviços › um serviço. */
export function ServicePage() {
  const { serviceId = '' } = useParams();
  return (
    <OwnersOnly>
      {({ timezone }) => (
        <EditServicePage key={serviceId} id={serviceId} timeZone={timezone} />
      )}
    </OwnersOnly>
  );
}

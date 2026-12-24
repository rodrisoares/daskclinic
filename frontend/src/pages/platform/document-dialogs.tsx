import { useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { useFieldArray } from 'react-hook-form';
import { z } from 'zod';
import { RadioField, SwitchField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { TextareaField, TextField } from '@/components/form/text-fields';
import { LegalText } from '@/components/legal/legal-text';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { ErrorState } from '@/components/ui/screen-state';
import { TextSkeleton } from '@/components/ui/skeleton';
import { StepList } from '@/components/ui/step-list';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import { ApiError, errorMessage, isSessionOver } from '@/lib/api/api-error';
import { formatDate } from '@/lib/format/format';
import { requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { parseSections } from '@/lib/legal/legal-documents';
import { addDays } from '@/lib/notifications/notification-times';
import {
  currentOf,
  DOCUMENT_TEXTS,
  markNewSections,
  nextVersionOf,
  publishEffects,
  scheduledOf,
} from '@/lib/platform/document-texts';
import {
  DOCUMENTS_KEY,
  documentsApi,
  documentTextKey,
} from '@/lib/platform/documents-api';
import type {
  DocumentKind,
  DocumentText,
  DocumentVersion,
  DocumentView,
} from '@/lib/platform/documents-api';
import { platformDate, platformDay } from '@/lib/platform/platform-days';
import { useDocumentText, useViewAction } from '@/lib/platform/use-platform';
import { DataRow, EffectList } from './platform-parts';

const MAX_ITEMS = 10;
const LAST = 2;
const NEW_ITEM = { title: '', text: '' };

type Values = {
  kind: string;
  changeSummary: string;
  changeItems: { title: string; text: string }[];
  body: string;
  isProvisional: boolean;
  effectiveOn: string;
};

/** Onde o resumo aparece. Pacientes aceitam no link e não veem o aviso. */
const summaryPlace = (kind: DocumentKind | null) =>
  kind === 'LINK_PRIVACY_POLICY'
    ? {
        hint: 'Fica no histórico das versões.',
        error: 'Ele fica no histórico das versões.',
      }
    : {
        hint: 'Aparece na tela "Os termos mudaram", antes do aceite.',
        error: 'Ele aparece na tela "Os termos mudaram".',
      };

const textFieldsFor = (kind: DocumentKind | null) => ({
  changeSummary: requiredText(
    `Escreva o resumo do que mudou. ${summaryPlace(kind).error}`,
    500,
  ),
  changeItems: z
    .array(
      z.object({
        title: requiredText('Escreva o título.', 120),
        text: requiredText('Escreva o que mudou.', 500),
      }),
    )
    .min(1)
    .max(MAX_ITEMS),
  body: requiredText('Cole o texto da versão nova.', 100_000),
});

/** Cada etapa confere os campos dela; a última, todos. */
function schemasFor(
  tomorrow: string,
  blockedKind: (kind: string) => string,
  textKind: DocumentKind | null,
) {
  const textFields = textFieldsFor(textKind);
  const loose = z.object({
    kind: z.string(),
    changeSummary: z.string(),
    changeItems: z.array(z.object({ title: z.string(), text: z.string() })),
    body: z.string(),
    isProvisional: z.boolean(),
    effectiveOn: z.string(),
  });
  const kind = z.string().superRefine((value, context) => {
    const message = blockedKind(value);
    if (message) context.addIssue({ code: 'custom', message });
  });
  return [
    loose.extend({ kind }),
    loose.extend(textFields),
    loose.extend({
      ...textFields,
      effectiveOn: z
        .string()
        .refine(
          (value) => value >= tomorrow,
          `Escolha uma data a partir de amanhã, ${formatDate(tomorrow)}.`,
        ),
    }),
  ] as z.ZodType<Values, Values>[];
}

const freshValues = (kind: DocumentKind, body: string): Values => ({
  kind,
  changeSummary: '',
  changeItems: [NEW_ITEM],
  body,
  isProvisional: true,
  effectiveOn: '',
});

/** A versão nova de um documento, ou a agendada, com o `editing`. */
export function VersionDialog({
  open,
  onClose,
  documents,
  initialKind,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  documents: DocumentView[];
  initialKind: DocumentKind;
  editing: DocumentText | null;
  onSaved: (kind: DocumentKind) => void;
}) {
  const id = useId();
  const itemsId = useId();
  const client = useQueryClient();
  const notify = useNotify();
  const now = useNow();
  const run = useViewAction<DocumentView[]>(DOCUMENTS_KEY);
  const first = editing ? 1 : 0;
  const [step, setStep] = useState(first);
  const [preview, setPreview] = useState(false);
  const [failure, setFailure] = useState('');
  /** O documento de que o texto na tela saiu. */
  const [filledKind, setFilledKind] = useState<DocumentKind | null>(null);
  const drafts = useRef(new Map<DocumentKind, Values>());
  const [hasDrafts, setHasDrafts] = useState(false);
  const tomorrow = addDays(platformDay(now), 1);

  const viewOf = (kind: string) =>
    documents.find((item) => item.kind === kind) ?? documents[0];
  const blockedKind = (kind: string) => {
    const scheduled = scheduledOf(viewOf(kind));
    return scheduled && !editing
      ? `${DOCUMENT_TEXTS[kind as DocumentKind].subject} a v${scheduled.version} agendada para ${platformDate(scheduled.effectiveAt)}. Edite a agendada, ou publique a próxima depois que ela começar a valer.`
      : '';
  };
  const form = useZodForm<Values, Values>(
    schemasFor(tomorrow, blockedKind, editing?.kind ?? filledKind)[step],
    editing
      ? {
          kind: editing.kind,
          changeSummary: editing.changeSummary,
          changeItems:
            editing.changeItems.length > 0 ? editing.changeItems : [NEW_ITEM],
          body: editing.body,
          isProvisional: editing.isProvisional,
          effectiveOn: platformDay(editing.effectiveAt),
        }
      : freshValues(initialKind, ''),
  );
  const { control } = form;
  const { isDirty, isSubmitting } = form.formState;
  const items = useFieldArray({ control, name: 'changeItems' });
  const values = form.watch();
  const view = viewOf(values.kind);
  const { name, who } = DOCUMENT_TEXTS[view.kind];
  const version = editing?.version ?? nextVersionOf(view);
  // Escolher o documento, sozinho, não é algo a perder.
  const dirty = step > 0 || filledKind ? isDirty || hasDrafts : false;

  /** Põe na tela o texto em vigor, ou o que a pessoa já tinha escrito nele. */
  const openText = async (kind: DocumentKind) => {
    if (filledKind === kind) return;
    const current = currentOf(viewOf(kind));
    const body = current
      ? (
          await client.fetchQuery({
            queryKey: documentTextKey(current.id),
            queryFn: ({ signal }) => documentsApi.text(current.id, signal),
          })
        ).body
      : '';
    if (filledKind && isDirty) {
      drafts.current.set(filledKind, { ...values, kind: filledKind });
      setHasDrafts(true);
    }
    form.reset(freshValues(kind, body));
    const draft = drafts.current.get(kind);
    if (draft) form.reset(draft, { keepDefaultValues: true });
    setFilledKind(kind);
  };

  const submit = async (output: Values) => {
    const kind = output.kind as DocumentKind;
    setFailure('');
    if (step === 0) {
      try {
        await openText(kind);
        setStep(1);
      } catch (error) {
        if (!isSessionOver(error)) setFailure(errorMessage(error));
      }
      return;
    }
    if (step < LAST) {
      setStep(LAST);
      return;
    }
    const { kind: _kind, ...input } = output;
    try {
      await run(() =>
        editing
          ? documentsApi.update(editing.id, input)
          : documentsApi.publish(kind, input),
      );
      onClose();
      onSaved(kind);
      notify.success(
        editing
          ? `${name} v${version} atualizada. Começa a valer em ${formatDate(input.effectiveOn)}.`
          : `${name} v${version} agendada para ${formatDate(input.effectiveOn)}. A publicação fica na auditoria da plataforma.`,
      );
    } catch (error) {
      // Um campo da etapa anterior recusado: volta para ela.
      if (
        error instanceof ApiError &&
        Object.keys(error.fields).some((field) => field !== 'effectiveOn')
      ) {
        setStep(1);
      }
      setFormApiError(form, error);
    }
  };

  const steps = ['Documento', 'Texto e resumo', 'Data e revisão'].slice(first);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar a versão agendada' : 'Publicar versão nova'}
      subtitle={
        editing
          ? `${name} · v${version}`
          : `${name} · a nova será a v${version}`
      }
      width={760}
      dirty={dirty}
      busy={isSubmitting}
      footer={
        <>
          {step === first ? (
            <ModalCancel busy={isSubmitting} />
          ) : (
            <Button
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => {
                setFailure('');
                setStep(step - 1);
              }}
            >
              {step === LAST ? 'Voltar e revisar' : 'Voltar'}
            </Button>
          )}
          <Button
            // Outro botão a cada etapa: o clique duplo não agenda sem revisar.
            key={step}
            type="submit"
            form={id}
            loading={isSubmitting}
            loadingText={step === LAST ? 'Salvando...' : 'Abrindo...'}
          >
            {step < LAST
              ? 'Continuar'
              : editing
                ? 'Salvar a versão'
                : 'Agendar a versão'}
          </Button>
        </>
      }
    >
      <StepList
        label="Etapas da publicação"
        steps={steps}
        current={step - first}
      />
      <Form id={id} form={form} onSubmit={submit}>
        {step === 0 && (
          <RadioField
            control={control}
            name="kind"
            label="Qual documento"
            options={documents.map((item) => {
              const scheduled = scheduledOf(item);
              return {
                value: item.kind,
                label: DOCUMENT_TEXTS[item.kind].name,
                detail: scheduled
                  ? `Já tem a v${scheduled.version} agendada para ${platformDate(scheduled.effectiveAt)}.`
                  : `A nova será a v${nextVersionOf(item)}. ${DOCUMENT_TEXTS[item.kind].who}.`,
              };
            })}
          />
        )}
        {step === 1 && (
          <>
            <TextareaField
              control={control}
              name="changeSummary"
              label="Resumo do que mudou"
              hint={summaryPlace(view.kind).hint}
            />
            <div
              role="group"
              aria-labelledby={itemsId}
              className="flex flex-col gap-3"
            >
              <p id={itemsId} className="text-sm font-medium text-label">
                O que mudou, item por item
              </p>
              <ul className="flex flex-col gap-3">
                {items.fields.map((item, index) => (
                  <li
                    key={item.id}
                    aria-label={`Item ${index + 1}`}
                    className="flex flex-col gap-3 rounded-xl border border-surface-border bg-surface-raised p-3.5"
                  >
                    <TextField
                      control={control}
                      name={`changeItems.${index}.title`}
                      label={`Título do item ${index + 1}`}
                      maxLength={120}
                      autoComplete="off"
                    />
                    <TextareaField
                      control={control}
                      name={`changeItems.${index}.text`}
                      label={`Texto do item ${index + 1}`}
                      rows={2}
                    />
                    {items.fields.length > 1 && (
                      <Button
                        variant="link"
                        className="self-start"
                        onClick={() => items.remove(index)}
                      >
                        Tirar o item {index + 1}
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {items.fields.length < MAX_ITEMS && (
                <Button
                  variant="secondary"
                  size="md"
                  className="self-start max-md:h-11"
                  onClick={() => items.append(NEW_ITEM)}
                >
                  Acrescentar um item
                </Button>
              )}
            </div>
            <div className="flex flex-col gap-3">
              {preview ? (
                <section
                  aria-label="Como o texto fica"
                  className="flex flex-col gap-4 rounded-xl border border-surface-border bg-surface-raised p-4"
                >
                  {values.body.trim() ? (
                    <LegalText
                      heading="h3"
                      sections={parseSections(values.body)}
                    />
                  ) : (
                    <p className="text-sm text-subtle">
                      Ainda não há texto para mostrar.
                    </p>
                  )}
                </section>
              ) : (
                <TextareaField
                  control={control}
                  name="body"
                  label="Texto da versão nova"
                  rows={14}
                  hint='Uma linha que começa com "## " vira título de seção. Uma linha em branco separa os parágrafos.'
                />
              )}
              <Button
                variant="secondary"
                size="md"
                className="self-start max-md:h-11"
                onClick={() => setPreview(!preview)}
              >
                {preview ? 'Voltar a editar o texto' : 'Ver como fica'}
              </Button>
            </div>
            <SwitchField
              control={control}
              name="isProvisional"
              label="Texto provisório"
              hint="Mostra que é um texto de exemplo, até a revisão jurídica."
            />
          </>
        )}
        {step === LAST && (
          <>
            <TextField
              control={control}
              name="effectiveOn"
              type="date"
              min={tomorrow}
              label="Começa a valer em"
              hint="A partir de amanhã, à 0h de Brasília."
            />
            <div className="flex flex-col gap-1">
              <strong className="text-sm font-semibold">
                Antes de {editing ? 'salvar' : 'agendar'}, veja o que fica
                registrado
              </strong>
              <dl className="flex flex-col">
                <DataRow label="Documento">{name}</DataRow>
                <DataRow label="Versão">v{version}</DataRow>
                <DataRow label="Começa a valer">
                  {values.effectiveOn
                    ? formatDate(values.effectiveOn)
                    : '(escolha a data)'}
                </DataRow>
                <DataRow label="Resumo">{values.changeSummary.trim()}</DataRow>
                <DataRow label="Quem aceita">{who}</DataRow>
              </dl>
            </div>
            <EffectList
              title="O que acontece"
              effects={publishEffects(view, version, values.effectiveOn)}
            />
          </>
        )}
      </Form>
      {failure && <Notice tone="error">{failure}</Notice>}
    </Modal>
  );
}

function subtitleOf({ status, effectiveAt }: DocumentVersion): string {
  const day = platformDate(effectiveAt);
  if (status === 'SCHEDULED') return `Começa a valer em ${day}`;
  return status === 'REPLACED' ? `Começou em ${day}` : `Vale desde ${day}`;
}

/** O texto de uma versão, com o que é novo nela. */
export function DocumentTextDialog({
  open,
  onClose,
  kind,
  version,
}: {
  open: boolean;
  onClose: () => void;
  kind: DocumentKind;
  version: DocumentVersion;
}) {
  const query = useDocumentText(version.id);
  const { data } = query;
  const sections = data ? markNewSections(data.body, data.previousBody) : [];
  const { changeSummary, changeItems, isProvisional } = version;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${DOCUMENT_TEXTS[kind].name} · v${version.version}`}
      subtitle={subtitleOf(version)}
      width={720}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      }
    >
      <div className="flex flex-col gap-1.5 rounded-xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm leading-normal wrap-anywhere">
        <strong className="font-semibold">Resumo do que mudou</strong>
        <p>{changeSummary}</p>
        {changeItems.length > 0 && (
          <ul className="flex list-disc flex-col gap-1 pl-[18px]">
            {changeItems.map(({ title, text }, index) => (
              <li key={index}>
                <strong className="font-medium">{title}</strong>: {text}
              </li>
            ))}
          </ul>
        )}
      </div>
      {data ? (
        <>
          {sections.some(({ isNew }) => isNew) && (
            <Notice>
              Os trechos marcados com "Novo nesta versão" mudaram desde a versão
              anterior.
            </Notice>
          )}
          <LegalText heading="h3" sections={sections} />
        </>
      ) : query.isError ? (
        <ErrorState
          description={errorMessage(query.error)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <TextSkeleton lines={8} />
      )}
      {isProvisional && (
        <p className="text-[13px] leading-[1.45] text-subtle">
          Texto de exemplo, até a revisão jurídica.
        </p>
      )}
    </Modal>
  );
}

import { LoadFailure } from '@/components/ui/load-failure';
import { useQueryClient } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { useNow } from '@/hooks/use-now';
import {
  currentOf,
  dayOrToday,
  DOCUMENT_TEXTS,
  documentNumbers,
  holders,
  scheduledOf,
  versionAcceptances,
  versionStatus,
} from '@/lib/platform/document-texts';
import { documentsApi, documentTextKey } from '@/lib/platform/documents-api';
import type {
  DocumentKind,
  DocumentText,
  DocumentVersion,
  DocumentView,
} from '@/lib/platform/documents-api';
import { useIsSuperAdmin } from '@/lib/platform/platform-access';
import { platformDate } from '@/lib/platform/platform-days';
import { useDocuments } from '@/lib/platform/use-platform';
import { cn } from '@/lib/utils';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { Acceptances } from './document-acceptances';
import { DocumentTextDialog, VersionDialog } from './document-dialogs';
import { PageIntro } from './platform-parts';
import { useDialog } from '@/hooks/use-dialog';

function DocumentPicker({
  documents,
  chosen,
  now,
  onChoose,
}: {
  documents: DocumentView[];
  chosen: DocumentKind;
  now: number;
  onChoose: (kind: DocumentKind) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Documento"
      className="grid grid-cols-1 gap-3 @min-[560px]:grid-cols-2 @min-[1000px]:grid-cols-4"
    >
      {documents.map((view) => {
        const { name, who } = DOCUMENT_TEXTS[view.kind];
        const current = currentOf(view);
        const scheduled = scheduledOf(view);
        const on = view.kind === chosen;
        return (
          <button
            key={view.kind}
            type="button"
            aria-pressed={on}
            onClick={() => onChoose(view.kind)}
            className={cn(
              'flex min-w-0 flex-col gap-1 rounded-[14px] border px-4 py-3.5 text-left text-[13px] leading-[1.4]',
              on
                ? 'border-brand bg-surface-active'
                : 'border-surface-border bg-surface hover:bg-surface-raised',
            )}
          >
            <strong className="text-[15px] font-semibold">{name}</strong>
            <span className="text-subtle">{who}</span>
            {current && (
              <span>
                Em vigor: v{current.version}, desde{' '}
                {dayOrToday(current.effectiveAt, now)}
              </span>
            )}
            {scheduled && (
              <span className="font-medium text-info-text">
                Agendada: v{scheduled.version}, começa em{' '}
                {platformDate(scheduled.effectiveAt)}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Versions({
  view,
  now,
  onRead,
  onEdit,
  editing,
}: {
  view: DocumentView;
  now: number;
  onRead: (version: DocumentVersion) => void;
  onEdit: (version: DocumentVersion) => void;
  editing: boolean;
}) {
  const { name } = DOCUMENT_TEXTS[view.kind];
  return (
    <SectionCard icon="document" title="Versões">
      {view.versions.length === 0 && (
        <p className="text-sm text-subtle">Ainda não há versão.</p>
      )}
      <ul className="flex flex-col empty:hidden">
        {view.versions.map((version) => {
          const { label, tone } = versionStatus(version, now);
          const { value, detail } = versionAcceptances(view, version);
          const by = (who: string | null) => (who ? ` por ${who}` : '');
          return (
            <li
              key={version.id}
              className="flex flex-col gap-2.5 border-b border-overlay-divider py-4 text-sm leading-[1.45] first:pt-0 last:border-b-0 last:pb-0"
            >
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold">
                  {name} v{version.version}
                </h3>
                <StatusTag tone={tone}>{label}</StatusTag>
                {version.isProvisional && (
                  <StatusTag tone="warning">Texto provisório</StatusTag>
                )}
              </div>
              <p className="wrap-anywhere">{version.changeSummary}</p>
              <p className="text-[13px] text-subtle">
                Publicada em {platformDate(version.createdAt)}
                {by(version.createdByName)}
                {version.updatedAt &&
                  `. Editada em ${platformDate(version.updatedAt)}${by(version.updatedByName)}`}
              </p>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <dl className="flex flex-wrap gap-x-8 gap-y-2">
                  <div>
                    <dt className="text-[13px] text-subtle">
                      {version.status === 'SCHEDULED'
                        ? 'Começa a valer'
                        : 'Começou a valer'}
                    </dt>
                    <dd>{platformDate(version.effectiveAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] text-subtle">Aceites</dt>
                    <dd>{value}</dd>
                    <dd className="text-[13px] text-subtle">{detail}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap gap-2.5 max-md:w-full max-md:[&>*]:h-11 max-md:[&>*]:flex-1">
                  {version.status === 'SCHEDULED' && (
                    <Button
                      variant="secondary"
                      size="md"
                      loading={editing}
                      loadingText="Abrindo..."
                      onClick={() => onEdit(version)}
                    >
                      Editar
                      <span className="sr-only"> a v{version.version}</span>
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => onRead(version)}
                  >
                    Ver o texto
                    <span className="sr-only"> da v{version.version}</span>
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

/** Como vão os aceites do Contrato, em poucas palavras. */
function ContractState({ view }: { view: DocumentView }) {
  const { totals } = view;
  const current = currentOf(view);
  const scheduled = scheduledOf(view);
  if (!totals) return null;
  const missing = totals.clinics - totals.completeClinics;
  return (
    <div className="flex flex-col gap-3">
      {current && (
        <Notice tone={missing === 0 ? 'success' : 'warning'}>
          <strong className="font-semibold">
            v{current.version} · em vigor.
          </strong>{' '}
          Cada titular aceita em nome da clínica.{' '}
          {missing === 0
            ? 'Ninguém falta.'
            : `${missing === 1 ? 'Falta' : 'Faltam'} ${holders(missing)}: só quem é titular fica travado, e a equipe continua trabalhando.`}
        </Notice>
      )}
      {scheduled && (
        <Notice>
          <strong className="font-semibold">
            v{scheduled.version} · agendada para{' '}
            {platformDate(scheduled.effectiveAt)}.
          </strong>{' '}
          Ninguém precisa aceitar até lá. Nesse dia, cada titular passa a faltar
          e aceita no próximo acesso.
        </Notice>
      )}
    </div>
  );
}

function DocumentsIntro({ action }: { action?: ReactNode }) {
  return (
    <PageIntro title="Documentos" action={action}>
      Termos de uso, Política de privacidade, Contrato de tratamento de dados e
      a Política de privacidade do link. Cada versão tem o texto, o resumo do
      que mudou e a data em que começa a valer.
    </PageIntro>
  );
}

function Documents({ documents }: { documents: DocumentView[] }) {
  const client = useQueryClient();
  const notify = useNotify();
  const now = useNow();
  const [kind, setKind] = useState<DocumentKind>(documents[0].kind);
  const [opening, setOpening] = useState(false);
  const publish = useDialog<{ editing: DocumentText | null }>();
  const reader = useDialog<DocumentVersion>();
  const view = documents.find((item) => item.kind === kind) ?? documents[0];
  const { name, who, whoDetail } = DOCUMENT_TEXTS[kind];

  const edit = async ({ id }: DocumentVersion) => {
    setOpening(true);
    try {
      const editing = await client.fetchQuery({
        queryKey: documentTextKey(id),
        queryFn: ({ signal }) => documentsApi.text(id, signal),
      });
      publish.show({ editing });
    } catch (error) {
      notify.apiError(error);
    } finally {
      setOpening(false);
    }
  };

  return (
    <>
      <DocumentsIntro
        action={
          <Button
            className="self-end max-md:h-12 max-md:w-full"
            onClick={() => publish.show({ editing: null })}
          >
            <Icon name="plus" strokeWidth={2} />
            Publicar versão nova
          </Button>
        }
      />
      <DocumentPicker
        {...{ documents, now }}
        chosen={kind}
        onChoose={setKind}
      />
      <p className="text-sm leading-normal">
        <strong className="font-semibold">{name}.</strong> Quem aceita: {who}.{' '}
        {whoDetail}
      </p>
      <dl
        aria-label="Resumo"
        className="grid grid-cols-1 gap-3 @min-[480px]:grid-cols-2 @min-[960px]:auto-cols-fr @min-[960px]:grid-flow-col @min-[960px]:grid-cols-none"
      >
        {documentNumbers(view, now).map(({ label, value, detail }) => (
          <div
            key={label}
            className="flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-surface-border bg-surface px-4 py-3.5"
          >
            <dt className="text-[13px] text-subtle">{label}</dt>
            <dd className="font-heading text-xl leading-tight font-semibold">
              {value}
            </dd>
            <dd className="text-xs leading-[1.45] text-subtle">{detail}</dd>
          </div>
        ))}
      </dl>
      <Notice>
        Os textos são de exemplo até a revisão jurídica. A versão nova só vale a
        partir da data escolhida, e a anterior fica guardada com os aceites
        dela. A equipe da plataforma não aceita nenhum destes documentos.
      </Notice>
      <Versions
        {...{ view, now }}
        editing={opening}
        onRead={reader.show}
        onEdit={(version) => void edit(version)}
      />
      {kind === 'DATA_PROCESSING_AGREEMENT' && <ContractState view={view} />}
      {kind === 'LINK_PRIVACY_POLICY' ? (
        <SectionCard icon="team" title="Quem aceitou e quem falta">
          <p className="text-sm leading-normal">
            Cada paciente aceita a política ao agendar pelo link, e o aceite
            fica com a data, a hora e a versão. Como o agendamento só segue
            depois do aceite, ninguém fica faltando. Os aceites ficam no
            histórico de cada paciente, na clínica.
          </p>
        </SectionCard>
      ) : (
        currentOf(view) && <Acceptances key={kind} documentView={view} />
      )}
      {publish.target && (
        <VersionDialog
          key={`publish-${publish.round}`}
          {...publish.props}
          documents={documents}
          initialKind={kind}
          editing={publish.target.editing}
          onSaved={setKind}
        />
      )}
      {reader.target && (
        <DocumentTextDialog
          key={`reader-${reader.round}`}
          {...reader.props}
          kind={kind}
          version={reader.target}
        />
      )}
    </>
  );
}

function DocumentsArea() {
  const query = useDocuments();
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      {query.data && query.data.length > 0 ? (
        <Documents documents={query.data} />
      ) : query.isError ? (
        <>
          <DocumentsIntro />
          <LoadFailure query={query} />
        </>
      ) : (
        <>
          <DocumentsIntro
            action={
              <Skeleton className="h-10 w-[190px] self-end max-md:h-12 max-md:w-full" />
            }
          />
          <LoadingLabel />
          <Skeleton className="h-[460px] rounded-[14px] md:h-[112px]" />
          <Skeleton className="h-[420px] rounded-[14px] md:h-[104px]" />
          <Skeleton className="h-[260px] rounded-[14px]" />
        </>
      )}
    </div>
  );
}

/** Plataforma › Documentos. Só do super admin. */
export function DocumentsPage() {
  return useIsSuperAdmin() ? <DocumentsArea /> : <PlaceholderPage missing />;
}

import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { z } from 'zod';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { EntryPage } from '@/components/entry/entry-page';
import { EntryPerson } from '@/components/entry/entry-person';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { Icon } from '@/components/icon';
import { LegalLink } from '@/components/legal/legal-link';
import { VersionHistory } from '@/components/legal/version-history';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/screen-state';
import { Spinner } from '@/components/ui/spinner';
import { useNotify } from '@/hooks/use-notify';
import { useSignOut } from '@/hooks/use-sign-out';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { legalApi } from '@/lib/legal/legal-api';
import type { LegalKind, PendingDocument } from '@/lib/legal/legal-api';
import {
  effectiveDate,
  LEGAL_DOCUMENTS,
  sinceEffective,
} from '@/lib/legal/legal-documents';
import { inClinic, ofClinic, roleOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { SessionClinic } from '@/lib/session/session-api';

const schema = z.object({
  accepted: z
    .boolean()
    .refine((value) => value, 'Marque que leu e aceita para continuar.'),
});

/** As frases de cada documento, com o artigo certo. */
const TEXTS: Record<
  LegalKind,
  { subject: string; object: string; read: string }
> = {
  TERMS_OF_USE: {
    subject: 'Os Termos de uso da DaskClinic têm',
    object: 'os Termos de uso',
    read: 'Ler os Termos de uso inteiros',
  },
  PRIVACY_POLICY: {
    subject: 'A Política de privacidade da DaskClinic tem',
    object: 'a Política de privacidade',
    read: 'Ler a Política de privacidade inteira',
  },
  DATA_PROCESSING_AGREEMENT: {
    subject: 'O Contrato de tratamento de dados tem',
    object: 'o Contrato de tratamento de dados',
    read: 'Ler o contrato inteiro',
  },
};

function introOf(
  { kind }: PendingDocument,
  clinicName: string,
  isFirst: boolean,
): string {
  const { subject, object } = TEXTS[kind];
  const isContract = kind === 'DATA_PROCESSING_AGREEMENT';
  const onBehalf = `em nome ${ofClinic(clinicName)}`;
  if (isFirst) {
    return `Para usar a DaskClinic, leia ${object} e aceite${isContract ? ` ${onBehalf}` : ''}.`;
  }
  return isContract
    ? `${subject} uma versão nova. Como titular, você aceita ${onBehalf}.`
    : `${subject} uma versão nova. Para continuar, leia o resumo do que mudou e aceite.`;
}

/** O quadro do documento: as versões, o que mudou e o texto inteiro. */
function DocumentCard({
  document,
  isFirst,
}: {
  document: PendingDocument;
  isFirst: boolean;
}) {
  const { kind, version, effectiveAt, replaces } = document;
  const { read } = TEXTS[kind];
  return (
    <article
      aria-labelledby="legal-document"
      className="flex flex-col gap-3 rounded-[14px] border border-surface-border bg-surface-raised p-4"
    >
      <div className="flex flex-col gap-0.5">
        <h2
          id="legal-document"
          className="text-base leading-[1.3] font-semibold"
        >
          {LEGAL_DOCUMENTS[kind].name} · versão {version}
        </h2>
        <span className="text-[13px] text-subtle">
          {isFirst || !replaces
            ? `Vale desde ${effectiveDate(effectiveAt)}.`
            : `Substitui a versão ${replaces.version}, de ${effectiveDate(replaces.effectiveAt)}.`}
        </span>
      </div>
      {!isFirst && (
        <>
          <VersionHistory document={document} />
          <h3 className="mt-0.5 text-[15px] leading-[1.3] font-semibold">
            O que mudou
          </h3>
          <p className="text-sm leading-normal text-label">
            {document.changeSummary}
          </p>
          {document.changeItems.length > 0 && (
            <ul className="flex flex-col gap-2">
              {document.changeItems.map(({ title, text }) => (
                <li
                  key={title}
                  className="flex items-start gap-2.5 rounded-xl border border-surface-border bg-surface px-3 py-2.5"
                >
                  <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand-soft-text">
                    <Icon name="document" size={17} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5 text-sm leading-[1.45]">
                    <strong className="font-semibold">{title}</strong>
                    <span className="text-[13px] text-subtle">{text}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <LegalLink
        kind={kind}
        className="inline-flex items-center gap-1.5 self-start text-sm font-medium"
      >
        <Icon name="document" size={16} strokeWidth={2} />
        {read}
      </LegalLink>
    </article>
  );
}

function AcceptForm({
  document,
  clinic,
  isFirst,
  onSettled,
}: {
  document: PendingDocument;
  clinic: SessionClinic;
  isFirst: boolean;
  /** Com `false`, o documento mudou enquanto a pessoa lia. */
  onSettled: (accepted: boolean) => Promise<void>;
}) {
  const notify = useNotify();
  const { signOut, leaving } = useSignOut();
  const form = useZodForm(schema, { accepted: false });
  const { versionId, kind, version } = document;
  const isContract = kind === 'DATA_PROCESSING_AGREEMENT';

  return (
    <>
      <DocumentCard document={document} isFirst={isFirst} />
      {isContract && (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-info-soft-border bg-info-soft px-3.5 py-3 text-sm leading-normal text-info-text"
        >
          <Icon name="patients" strokeWidth={2} className="mt-px" />
          <div className="flex min-w-0 flex-col gap-[3px]">
            <strong className="font-semibold">Só você precisa aceitar</strong>
            <span>
              O contrato é aceito por quem é titular, em nome da clínica. A
              equipe {ofClinic(clinic.name)} continua trabalhando normalmente.
            </span>
          </div>
        </div>
      )}
      <Form
        form={form}
        onSubmit={async () => {
          try {
            await legalApi.accept(versionId);
          } catch (error) {
            notify.apiError(error);
            const isOutdated =
              error instanceof ApiError &&
              error.code === 'LEGAL_VERSION_OUTDATED';
            if (isOutdated) await onSettled(false);
            return;
          }
          await onSettled(true);
        }}
      >
        <CheckboxField
          control={form.control}
          name="accepted"
          label={`Li e aceito ${TEXTS[kind].object} (versão ${version})${isContract ? `, em nome ${ofClinic(clinic.name)}` : ''}.`}
          className="[&>label]:text-[15px]"
          hint="O aceite fica registrado com a data, a hora e o IP."
        />
        <div className="flex flex-col gap-2.5">
          <Button
            type="submit"
            size="xl"
            loading={form.formState.isSubmitting}
            loadingText="Salvando..."
          >
            Aceitar e continuar
            <Icon name="arrowRight" strokeWidth={2} />
          </Button>
          <Button
            variant="secondary"
            size="xl"
            loading={leaving}
            onClick={signOut}
          >
            {!leaving && <Icon name="logout" strokeWidth={2} />}
            Sair sem aceitar
          </Button>
        </div>
      </Form>
      <EntryNote>
        {isContract && !isFirst
          ? 'Até você aceitar, só a sua entrada fica parada.'
          : 'Sem o aceite, não dá para usar o sistema.'}{' '}
        Quer ler com calma? Saia: esta tela aparece de novo no próximo acesso.
      </EntryNote>
    </>
  );
}

/** O aceite dos documentos da DaskClinic, um por vez, antes de usar o sistema. */
export function AcceptLegalPage() {
  const { session, person, destination, legalAccepted } = useSession();
  const notify = useNotify();
  const required = session?.pending === 'ACCEPT_LEGAL';
  const [done, setDone] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const documents = useQuery({
    queryKey: ['legal-pending', session?.user.id, session?.activeClinicId],
    queryFn: legalApi.pending,
    enabled: required,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  // Tudo aceito, aqui ou em outra aba.
  const nothingLeft = required && documents.data?.length === 0;
  useEffect(() => {
    if (nothingLeft) void legalAccepted();
  }, [nothingLeft, legalAccepted]);

  // O documento seguinte começa do alto, e o leitor de tela ouve o título.
  useEffect(() => {
    if (done === 0) return;
    window.scrollTo({ top: 0 });
    top.current?.focus({ preventScroll: true });
  }, [done]);

  const clinic = session?.clinics.find(
    ({ id }) => id === session.activeClinicId,
  );
  if (!person || !clinic || !required) {
    return <Navigate to={destination} replace />;
  }

  const document = documents.data?.[0];
  const isFirst = document?.accepted.length === 0;
  const total = done + (documents.data?.length ?? 0);
  const title = isFirst
    ? 'Antes de começar, aceite os termos'
    : 'Os termos mudaram';
  const place = clinic.isHolder ? ofClinic(clinic.name) : inClinic(clinic.name);

  /** Busca o que ainda falta. Sem nada, a sessão é lida de novo e abre o sistema. */
  const next = async (accepted: boolean) => {
    const { error, data = [] } = await documents.refetch();
    if (error) notify.apiError(error);
    else if (accepted && data.length > 0) setDone(done + 1);
  };

  return (
    <EntryPage
      title={title}
      width="lg"
      top={
        <EntryPerson
          person={person}
          line={`${person.name} · ${roleOf(clinic)} ${place}`}
        />
      }
    >
      {document ? (
        <>
          <div ref={top} tabIndex={-1} className="outline-none">
            <EntryHeading
              icon="document"
              badge={
                [
                  !isFirst &&
                    `Versão nova · ${sinceEffective(document.effectiveAt)}`,
                  total > 1 && `${done + 1} de ${total}`,
                ]
                  .filter(Boolean)
                  .join(' · ') || undefined
              }
              title={title}
            >
              {introOf(document, clinic.name, isFirst)}
            </EntryHeading>
          </div>
          <AcceptForm
            key={document.versionId}
            document={document}
            clinic={clinic}
            isFirst={isFirst}
            onSettled={next}
          />
        </>
      ) : documents.isError ? (
        <ErrorState
          description={errorMessage(documents.error)}
          retrying={documents.isFetching}
          onRetry={() => void documents.refetch()}
        />
      ) : (
        <div role="status" className="flex justify-center py-16 text-link">
          <Spinner className="size-6" />
          <span className="sr-only">Carregando...</span>
        </div>
      )}
    </EntryPage>
  );
}

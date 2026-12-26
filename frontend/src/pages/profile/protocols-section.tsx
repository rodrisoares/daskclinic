import { useId, useState } from 'react';
import { Link } from 'react-router';
import { WriteButton } from '@/components/subscription/write-button';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { StatusTag } from '@/components/ui/status-tag';
import { useNotify } from '@/hooks/use-notify';
import { formatDate } from '@/lib/format/format';
import { clockTime } from '@/lib/notifications/notification-times';
import type {
  MyProfessionalView,
  MyProtocol,
} from '@/lib/professionals/professionals-api';
import { servicePath } from '@/lib/services/paths';
import { stepsText } from '@/lib/services/protocol';
import { inSentence } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { cn } from '@/lib/utils';
import { MyProfessionalSection } from './my-professional-section';
import { MyProtocolDialog } from './my-protocol-dialog';
import type { ProtocolWindow } from './my-protocol-dialog';

/** "05/12/2026", no fuso da clínica. */
const dateOf = (at: string, timeZone: string) =>
  formatDate(clockTime(at, timeZone));

function ProtocolCard({
  protocol: { serviceId, name, clinic, own },
  timeZone,
  isOwner,
  onOpen,
}: {
  protocol: MyProtocol;
  timeZone: string;
  /** Quem é dono também muda o da clínica, na tela do serviço. */
  isOwner: boolean;
  onOpen: (window: ProtocolWindow) => void;
}) {
  const id = useId();
  const isOutdated = own?.isOutdated ?? false;
  const label = <span className="sr-only">, {name}</span>;
  const toService = isOwner && (
    <Link
      to={servicePath(serviceId)}
      className="inline-block font-medium text-link hover:underline max-md:py-2"
    >
      Abrir na tela do serviço
      {label}
    </Link>
  );
  const compare = (
    <Button
      size="sm"
      variant={isOutdated ? 'primary' : 'secondary'}
      className="max-md:h-11"
      onClick={() => onOpen('compare')}
    >
      Comparar
      {label}
    </Button>
  );
  const edit = (
    <WriteButton
      size="sm"
      variant="secondary"
      className="max-md:h-11"
      onClick={() => onOpen('edit')}
    >
      Editar a minha
      {label}
    </WriteButton>
  );
  return (
    <li
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-xl border p-4',
        isOutdated
          ? 'col-span-full border-warning-soft-border bg-warning-soft/40'
          : clinic
            ? 'border-surface-border'
            : 'border-dashed border-input-border bg-surface-raised',
      )}
    >
      <article aria-labelledby={id} className="contents">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className={cn(
              'flex size-9 flex-none items-center justify-center rounded-lg',
              isOutdated
                ? 'bg-tag-warning-bg text-tag-warning-text'
                : clinic
                  ? 'bg-brand-soft text-brand-soft-text'
                  : 'bg-tag-neutral-bg text-tag-neutral-text',
            )}
          >
            <Icon name="clipboard" strokeWidth={2} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h3
              id={id}
              className="text-[15px] leading-[1.35] font-semibold wrap-anywhere"
            >
              {name}
            </h3>
            <span className="flex flex-wrap gap-1.5">
              {!clinic ? (
                <StatusTag>Sem protocolo da clínica</StatusTag>
              ) : own ? (
                <StatusTag tone="info">Versão própria</StatusTag>
              ) : (
                <StatusTag>Usa o da clínica</StatusTag>
              )}
              {clinic && isOutdated && (
                <StatusTag tone="warning">
                  A clínica mudou em{' '}
                  {dateOf(clinic.updatedAt, timeZone).slice(0, 5)}
                </StatusTag>
              )}
            </span>
          </div>
        </div>
        {clinic ? (
          <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-[1.45]">
            <dt className="text-subtle">Da clínica</dt>
            <dd>
              {stepsText(clinic.steps.length)} · atualizado em{' '}
              {dateOf(clinic.updatedAt, timeZone)}
              {toService && <span className="block">{toService}</span>}
            </dd>
            {own && (
              <>
                <dt className="text-subtle">Sua versão</dt>
                <dd className="wrap-anywhere">
                  {stepsText(own.steps.length)} · de{' '}
                  {dateOf(own.updatedAt, timeZone)}
                  {!own.updatedByMe &&
                    own.updatedByName &&
                    `, editada por ${inSentence(own.updatedByName)}`}
                </dd>
              </>
            )}
          </dl>
        ) : (
          <p className="text-[13px] leading-normal text-nav-text">
            A clínica ainda não escreveu o protocolo. Quando escrever, você pode
            ter a sua versão.
            {toService && <span className="block">{toService}</span>}
          </p>
        )}
        {clinic && (
          <div className="mt-auto flex flex-wrap items-center gap-2">
            {own ? (
              <>
                {isOutdated ? compare : edit}
                {isOutdated ? edit : compare}
                <WriteButton
                  size="sm"
                  variant="link"
                  className="ml-auto text-error-text underline max-md:h-11"
                  onClick={() => onOpen('drop')}
                >
                  Voltar a usar o da clínica
                  {label}
                </WriteButton>
              </>
            ) : (
              <>
                <WriteButton
                  size="sm"
                  variant="secondary"
                  className="max-md:h-11"
                  onClick={() => onOpen('write')}
                >
                  Escrever a minha versão
                  {label}
                </WriteButton>
                <Button
                  size="sm"
                  variant="secondary"
                  className="max-md:h-11"
                  onClick={() => onOpen('see')}
                >
                  Ver o da clínica
                  {label}
                </Button>
              </>
            )}
          </div>
        )}
      </article>
    </li>
  );
}

function Protocols({ view }: { view: MyProfessionalView }) {
  const { protocols, holderName } = view;
  const { clinic } = useSession();
  const notify = useNotify();
  const timeZone = clinic?.timezone ?? 'America/Sao_Paulo';
  // Guarda o protocolo de quando a janela abriu: se ele sair da lista com ela
  // aberta, a janela fica, com o que foi digitado e o motivo da recusa.
  const [target, setTarget] = useState<{
    protocol: MyProtocol;
    window: ProtocolWindow;
    round: number;
  } | null>(null);
  const [open, setOpen] = useState(false);
  const show = (protocol: MyProtocol, window: ProtocolWindow) => {
    setTarget((before) => ({
      protocol,
      window,
      round: (before?.round ?? 0) + 1,
    }));
    setOpen(true);
  };
  const current = target?.protocol;
  const outdated = protocols.filter(({ own }) => own?.isOutdated);
  // O que falta conferir vem primeiro, e a grade fica sem buracos.
  const ordered = [
    ...outdated,
    ...protocols.filter((protocol) => !outdated.includes(protocol)),
  ];

  return (
    <>
      {outdated.length > 0 && (
        <ul className="flex flex-col gap-2.5">
          {outdated.map((protocol) => {
            const { serviceId, name, clinic: theirs } = protocol;
            return (
              <li
                key={serviceId}
                className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-warning-soft-border bg-warning-soft px-3.5 py-3"
              >
                <Icon
                  name="alert"
                  size={20}
                  strokeWidth={2}
                  className="text-warning-strong-text"
                />
                <span className="min-w-0 flex-1 basis-60 text-sm leading-normal wrap-anywhere">
                  {theirs?.updatedByName ?? 'A clínica'} mudou o protocolo de{' '}
                  <strong className="font-semibold">{name}</strong>
                  {theirs && ` em ${dateOf(theirs.updatedAt, timeZone)}`}.
                  Confira a sua versão.
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="max-md:h-11"
                  onClick={() => show(protocol, 'compare')}
                >
                  Comparar as versões
                  <span className="sr-only">, {name}</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {protocols.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input-border px-4 py-6 text-center text-sm text-label">
          Você ainda não realiza nenhum procedimento. Quem marca os serviços são
          os donos.
        </p>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-3.5">
          {ordered.map((protocol) => (
            <ProtocolCard
              key={protocol.serviceId}
              protocol={protocol}
              timeZone={timeZone}
              isOwner={view.professional.role === 'OWNER'}
              onOpen={(window) => show(protocol, window)}
            />
          ))}
        </ul>
      )}
      <p className="text-xs leading-normal text-subtle">
        Quem escreve o protocolo da clínica são os donos
        {holderName && ` (titular: ${holderName})`}. As consultas, como a
        avaliação e o retorno, não têm protocolo. Toda mudança, da clínica ou
        sua, fica na auditoria.
      </p>
      {target && current?.clinic && (
        <MyProtocolDialog
          key={target.round}
          open={open}
          onClose={() => setOpen(false)}
          start={target.window}
          latest={
            protocols.find(
              ({ serviceId }) => serviceId === current.serviceId,
            ) ?? null
          }
          name={current.name}
          serviceId={current.serviceId}
          clinic={current.clinic}
          own={current.own}
          dateOf={(at) => dateOf(at, timeZone)}
          onDone={(message) => {
            setOpen(false);
            notify.success(message);
          }}
        />
      )}
    </>
  );
}

/** Meu perfil › Protocolos. */
export const ProtocolsSection = () => (
  <MyProfessionalSection
    title="Protocolos"
    description="Os passos de cada procedimento que você realiza. Você pode ter a sua versão, partindo de uma cópia do protocolo da clínica. No atendimento, o “Ver protocolo” abre a sua versão."
    skeleton={['h-[190px]', 'h-[170px]', 'h-[170px]']}
  >
    {(view) => <Protocols view={view} />}
  </MyProfessionalSection>
);

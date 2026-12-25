import { photoUrl } from '@/lib/images/person-photo';
import { HIDDEN_PRICES_TEXT } from '@/lib/support/support-texts';
import { useId } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { SoonLink } from '@/components/soon-link';
import { Notice } from '@/components/ui/notice';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { useNow } from '@/hooks/use-now';
import { formatMoney } from '@/lib/format/format';
import { CYCLE_NAMES } from '@/lib/plan/plan-prices';
import type { OwnershipView } from '@/lib/ownership/ownership-api';
import { firstNameOf, initialsOf, ofClinic } from '@/lib/session/person';
import { dateText } from '@/lib/team/people';
import { cn } from '@/lib/utils';

/** O cartão principal da tela. O título recebe o foco quando ele muda. */
export function StageCard({
  title,
  tag,
  tone,
  children,
}: {
  title: string;
  tag?: ReactNode;
  /** A faixa de cima: esperando uma resposta ou feito. */
  tone?: 'waiting' | 'done';
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]',
        tone === 'waiting' && 'border-t-[5px] border-t-warning-strong-text',
        tone === 'done' && 'border-t-[5px] border-t-success-text',
      )}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <h2
          id={id}
          tabIndex={-1}
          className="min-w-0 flex-1 basis-60 font-heading text-[17px] leading-[1.3] font-semibold wrap-anywhere outline-none"
        >
          {title}
        </h2>
        {tag}
      </div>
      {children}
    </section>
  );
}

/** Quem é titular agora, e o que está em andamento. */
export function HolderCard({
  view: { holder, request, passedTo },
  clinicName,
  timeZone,
}: {
  view: OwnershipView;
  clinicName: string;
  timeZone: string;
}) {
  const { name, photo, isMe, alsoAttends, since } = holder;
  const today = dateText(new Date(useNow()).toISOString(), timeZone);
  const day = since && dateText(since, timeZone);
  return (
    <div className="flex flex-wrap items-center gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-3.5 md:px-[18px]">
      <UserAvatar
        initials={initialsOf(name)}
        color="rosa"
        photo={photoUrl(photo)}
        className="size-11 text-[15px]"
      />
      <p className="flex min-w-0 flex-1 basis-44 flex-col gap-0.5">
        <span className="text-[13px] text-subtle">
          Titular {ofClinic(clinicName)}
        </span>
        <strong className="text-base font-semibold wrap-anywhere">
          {name}
          {isMe && ' (você)'}
        </strong>
        <span className="text-[13px] text-label">
          Dono(a) · {alsoAttends && 'também atende · '}
          {day
            ? `titular desde ${day === today ? `hoje, ${day}` : day}`
            : 'titular desde a criação da clínica'}
        </span>
      </p>
      {request?.direction === 'sent' ? (
        <StatusTag tone="warning">
          Pedido aberto para {firstNameOf(request.name)}
        </StatusTag>
      ) : passedTo ? (
        <StatusTag tone="success">Novo titular</StatusTag>
      ) : (
        <StatusTag tone="info">Titular</StatusTag>
      )}
    </div>
  );
}

/** Os outros donos não pedem nada por aqui. */
export function NotHolder() {
  return <Notice>Só quem é titular passa a titularidade.</Notice>;
}

function List({
  title,
  className,
  children,
}: {
  title: string;
  className: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className={cn('text-sm font-semibold', className)}>{title}</h3>
      <ul className="flex list-disc flex-col gap-1 pl-[18px] text-sm leading-normal">
        {children}
      </ul>
    </div>
  );
}

export function WhatChanges({
  view: { holder, request, plan },
}: {
  view: OwnershipView;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-3.5 rounded-[14px] border border-surface-border bg-surface px-4 py-4 md:px-5 md:py-[18px]"
    >
      <div className="flex items-center gap-3">
        <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand-soft-text">
          <Icon name="info" strokeWidth={2} />
        </span>
        <h2
          id={id}
          className="font-heading text-[17px] leading-[1.3] font-semibold"
        >
          O que muda e o que não muda
        </h2>
      </div>
      <List title="Passa para o novo titular" className="text-info-text">
        <li>
          Alterar o Meu plano: ciclo, dados de cobrança e o pedido de
          cancelamento.
        </li>
        <li>Criar, promover, rebaixar ou desativar donos.</li>
        <li>Exportar todos os dados da clínica.</li>
        <li>Transferir a titularidade de novo.</li>
      </List>
      <List title="Fica igual" className="text-success-text">
        <li>
          {request?.direction === 'received'
            ? `${holder.name} continua como dono(a), com acesso a tudo.`
            : 'Você continua como dono(a), com acesso a tudo.'}
        </li>
        <li>Os dados de cobrança seguem os mesmos até o novo titular mudar.</li>
        <li>
          O ciclo {CYCLE_NAMES[plan.cycle]} e o valor
          {plan.monthlyCents === null
            ? `. ${HIDDEN_PRICES_TEXT}`
            : ` de ${formatMoney(plan.monthlyCents)} por mês.`}
        </li>
        <li>Pacientes, agenda, configurações, equipe e todo o histórico.</li>
      </List>
      <Notice>
        O pedido, o cancelamento, a recusa e o aceite ficam na{' '}
        <SoonLink className="font-semibold text-inherit">auditoria</SoonLink>.
      </Notice>
    </section>
  );
}

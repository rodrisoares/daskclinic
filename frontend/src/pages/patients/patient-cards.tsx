import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { SoonTag, SoonText } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { patientPath } from '@/lib/patients/paths';
import {
  dateIn,
  NO_PROMOTIONS,
  ORIGIN_LABELS,
  PROMOTIONS_EFFECTS,
  promotionsText,
  sinceText,
} from '@/lib/patients/patient-texts';
import type { PatientView } from '@/lib/patients/patients-api';
import { firstNameOf } from '@/lib/session/person';
import { cn } from '@/lib/utils';

const FIRST_REFERRALS = 5;
const LINK = 'font-medium text-link underline hover:no-underline';

/** Um cartão de dentro das abas. */
export function PatientCard({
  title,
  tag,
  children,
}: {
  title: string;
  tag?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-2.5 rounded-[10px] border border-surface-border px-4 py-3.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={id} className="font-heading text-[15px] font-semibold">
          {title}
        </h3>
        {tag}
      </div>
      {children}
    </section>
  );
}

export const SoonCard = ({ title }: { title: string }) => (
  <PatientCard title={title} tag={<SoonTag />}>
    <SoonText />
  </PatientCard>
);

/** Um quadro de cima cujo dado ainda não existe. */
export const SoonTile = ({ title }: { title: string }) => (
  <div className="flex min-w-0 flex-col items-start gap-1.5 rounded-xl border border-surface-border bg-surface px-4 py-3.5">
    <span className="text-xs text-subtle">{title}</span>
    <SoonTag />
  </div>
);

/** Quem espera uma vaga. Ainda não existe. */
export function WaitingListCard({ text }: { text: string }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2.5 rounded-xl border border-surface-border px-[18px] py-4"
    >
      <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-brand-soft text-brand-soft-text">
        <Icon name="hourglass" strokeWidth={2} />
      </span>
      <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={id} className="font-heading text-[15px] font-semibold">
            Lista de espera
          </h3>
          <SoonTag />
        </div>
        <p className="text-[13px] leading-[1.4] text-subtle">{text}</p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        disabled
        className="max-md:h-11 max-md:w-full"
      >
        <Icon name="plus" size={16} strokeWidth={2} />
        Adicionar à lista de espera
      </Button>
    </section>
  );
}

/** De onde a pessoa veio e quem ela indicou. */
export function ReferralsCard({
  patient: { origin, referredBy, referrals },
  timeZone,
}: {
  patient: PatientView;
  timeZone: string;
}) {
  const [showsAll, setShowsAll] = useState(false);
  const shown = showsAll ? referrals : referrals.slice(0, FIRST_REFERRALS);
  return (
    <PatientCard title="Indicações">
      <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-2.5 gap-y-2 text-sm md:grid-cols-[110px_minmax(0,1fr)]">
        <dt className="text-subtle">Veio por</dt>
        <dd className="wrap-anywhere">
          <OriginText {...{ origin, referredBy }} />
        </dd>
        <dt className="text-subtle">Indicou</dt>
        <dd className="min-w-0">
          {referrals.length === 0 ? (
            'Ninguém ainda'
          ) : (
            <ul className="flex flex-col gap-1.5">
              {shown.map(({ id, name, isActive, createdAt }) => (
                <li key={id} className="wrap-anywhere">
                  <Link to={patientPath(id)} className={LINK}>
                    {name}
                  </Link>
                  , {sinceText(createdAt, timeZone)}
                  {!isActive && (
                    <StatusTag className="ml-1.5 px-2 py-px">Inativo</StatusTag>
                  )}
                </li>
              ))}
            </ul>
          )}
          {referrals.length > FIRST_REFERRALS && (
            <Button
              variant="link"
              size="sm"
              aria-expanded={showsAll}
              className="-ml-1 max-md:h-11"
              onClick={() => setShowsAll(!showsAll)}
            >
              {showsAll ? 'Ver menos' : `Ver todos (${referrals.length})`}
            </Button>
          )}
        </dd>
      </dl>
    </PatientCard>
  );
}

/** "Instagram", ou "Indicação, de Paula Nunes", com o link de quem é paciente. */
export function OriginText({
  origin,
  referredBy,
}: Pick<PatientView, 'origin' | 'referredBy'>) {
  if (!origin) return 'Não informada';
  if (!referredBy) return ORIGIN_LABELS[origin];
  const { patientId, name } = referredBy;
  return (
    <>
      {ORIGIN_LABELS[origin]}, de{' '}
      {patientId ? (
        <Link to={patientPath(patientId)} className={LINK}>
          {name}
        </Link>
      ) : (
        name
      )}
    </>
  );
}

export function NotesCard({
  patient: { notes, notesEdited },
  timeZone,
}: {
  patient: PatientView;
  timeZone: string;
}) {
  return (
    <PatientCard title="Observações">
      <p className="text-sm leading-normal wrap-anywhere whitespace-pre-line text-label">
        {notes ?? 'Sem observações.'}
      </p>
      {notes && notesEdited && (
        <p className="text-xs wrap-anywhere text-subtle">
          Editado por {notesEdited.by ?? 'alguém no acesso de suporte'} em{' '}
          {dateIn(notesEdited.at, timeZone)}
        </p>
      )}
    </PatientCard>
  );
}

/** Se a pessoa recebe as promoções, e o botão de marcar ou desmarcar. */
export function PromotionsCard({
  patient: { name, promotions },
  timeZone,
  onChange,
}: {
  patient: PatientView;
  timeZone: string;
  onChange: () => void;
}) {
  return (
    <PatientCard
      title="Promoções"
      tag={
        <StatusTag tone={promotions ? 'neutral' : 'success'}>
          {promotions ? NO_PROMOTIONS : 'Recebe'}
        </StatusTag>
      }
    >
      <p className="text-sm leading-normal wrap-anywhere text-label">
        {promotions
          ? promotionsText(promotions, timeZone)
          : `${firstNameOf(name)} recebe as promoções da clínica. Se pedir para não receber, marque aqui.`}
      </p>
      {promotions && (
        <p className="text-[13px] leading-normal text-subtle">
          {PROMOTIONS_EFFECTS.join(' ')}
        </p>
      )}
      <WriteButton
        variant="secondary"
        size="sm"
        className={cn('self-start max-md:h-11')}
        onClick={onChange}
      >
        {promotions ? 'Desmarcar' : 'Não quer receber promoções'}
      </WriteButton>
    </PatientCard>
  );
}

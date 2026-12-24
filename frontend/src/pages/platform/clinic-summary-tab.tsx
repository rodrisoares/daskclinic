import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { SectionCard, SoonText } from '@/components/ui/section-card';
import { formatMoney } from '@/lib/format/format';
import { LEGAL_DOCUMENTS } from '@/lib/legal/legal-documents';
import {
  CLINIC_TYPES,
  CYCLE_LABELS,
  isBeforePaying,
  planText,
} from '@/lib/platform/clinic-texts';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { platformDate } from '@/lib/platform/platform-days';
import { seatsText } from '@/lib/plan/plan-prices';
import { firstNameOf, joinNames } from '@/lib/session/person';
import { cn } from '@/lib/utils';
import { ClinicTags, DataRow } from './platform-parts';

const Soon = () => <span className="text-subtle">Em breve</span>;

/** A linha menor embaixo de um dado. */
export const Detail = ({ children }: { children: ReactNode }) => (
  <span className="block text-[13px] text-subtle">{children}</span>
);

/** As vagas em uso, quem as ocupa e a última mudança. */
export function SeatsInfo({ clinic }: { clinic: ClinicDetail }) {
  const { seats, usedSeats, seatHolders, lastSeatChange } = clinic;
  return (
    <>
      {usedSeats} de {seatsText(seats)} em uso
      {seatHolders.length > 0 && (
        <Detail>
          Ocupam:{' '}
          {joinNames(
            seatHolders.map(({ name, kind }) =>
              kind === 'invite' ? `${name} (convite)` : name,
            ),
          )}
          .
        </Detail>
      )}
      {lastSeatChange && (
        <Detail>
          Eram {lastSeatChange.from} até {platformDate(lastSeatChange.at)},
          quando {lastSeatChange.byName}
          {lastSeatChange.byPlatform && ', da equipe da DaskClinic,'} mudou para{' '}
          {lastSeatChange.to}.
        </Detail>
      )}
    </>
  );
}

/** Desde quando a clínica existe e, se houve, o começo do teste. */
export function SinceInfo({ clinic }: { clinic: ClinicDetail }) {
  const { createdAt, createdByPlatform, createdByName, trialStartedAt } =
    clinic;
  const origin = createdByPlatform
    ? `criada pela equipe da DaskClinic${createdByName ? ` (${createdByName})` : ''}`
    : 'pelo cadastro do site';
  return (
    <>
      {platformDate(createdAt)}
      <Detail>
        {origin.charAt(0).toUpperCase() + origin.slice(1)}
        {trialStartedAt
          ? `, com o teste desde ${platformDate(trialStartedAt)}.`
          : '. O teste ainda não começou.'}
      </Detail>
    </>
  );
}

function LegalInfo({
  clinic,
  onSeeTeam,
}: {
  clinic: ClinicDetail;
  onSeeTeam: () => void;
}) {
  const terms = clinic.legal.find(({ kind }) => kind === 'TERMS_OF_USE');
  if (!terms || terms.people.length === 0) return <>Ninguém aceitou ainda</>;
  const missing = terms.people.filter(({ acceptedAt }) => !acceptedAt);
  const done = terms.people.length - missing.length;
  return (
    <>
      {LEGAL_DOCUMENTS.TERMS_OF_USE.name} v{terms.version}: {done} de{' '}
      {terms.people.length} {done === 1 ? 'aceitou' : 'aceitaram'}
      {missing.length > 0 && (
        <Detail>
          {missing.length === 1 ? 'Falta' : 'Faltam'}{' '}
          {joinNames(missing.map(({ name }) => firstNameOf(name)))}.
        </Detail>
      )}
      <Button
        variant="link"
        size="sm"
        className={cn(
          'h-auto min-h-6 px-0 underline',
          missing.length === 0 && 'ml-2',
        )}
        onClick={onSeeTeam}
      >
        Ver na equipe
      </Button>
    </>
  );
}

/** A aba Resumo. O atendente não vê cobrança nem valores. */
export function SummaryTab({
  clinic,
  isSuperAdmin,
  onOpenTab,
}: {
  clinic: ClinicDetail;
  isSuperAdmin: boolean;
  onOpenTab: (tab: 'equipe' | 'assinatura') => void;
}) {
  const { holder, type, monthlyCents, cycle } = clinic;
  return (
    <>
      <SectionCard icon="building" title="Dados da clínica">
        <dl className="flex flex-col">
          <DataRow label="Tipo">
            {type ? CLINIC_TYPES[type] : 'Não informado'}
          </DataRow>
          <DataRow label="Endereço">
            <Soon />
          </DataRow>
          <DataRow label="Telefone">
            <Soon />
          </DataRow>
          <DataRow label="Link público">
            <Soon />
          </DataRow>
          <DataRow label="Titular">
            {holder ? `${holder.name} · ${holder.email}` : 'Ainda sem titular'}
          </DataRow>
          <DataRow label="Documentos">
            <LegalInfo clinic={clinic} onSeeTeam={() => onOpenTab('equipe')} />
          </DataRow>
          <DataRow label="Clínicas em risco">
            <Soon />
          </DataRow>
          {isSuperAdmin && (
            <DataRow label="Cobrança">
              <Soon />
            </DataRow>
          )}
        </dl>
      </SectionCard>
      {isSuperAdmin ? (
        <SectionCard
          icon="receipt"
          title="Assinatura"
          subtitle={planText(clinic)}
          action={
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11"
              onClick={() => onOpenTab('assinatura')}
            >
              Ver assinatura
            </Button>
          }
        >
          <dl className="flex flex-col">
            <DataRow label="Situação">
              <ClinicTags clinic={clinic} />
            </DataRow>
            <DataRow label="Vagas">
              <SeatsInfo clinic={clinic} />
            </DataRow>
            {monthlyCents !== null && (
              <DataRow label="Valor por mês">
                {formatMoney(monthlyCents)}
                {isBeforePaying(clinic) && <Detail>ao assinar</Detail>}
              </DataRow>
            )}
            <DataRow label="Desconto">
              <Soon />
            </DataRow>
            <DataRow label="Faturas">
              <Soon />
            </DataRow>
            <DataRow label="Indicações">
              <Soon />
            </DataRow>
          </dl>
        </SectionCard>
      ) : (
        <SectionCard
          icon="receipt"
          title="Assinatura"
          subtitle="Sem valores: preço, desconto e faturas ficam com o super admin."
        >
          <dl className="flex flex-col">
            <DataRow label="Situação">
              <ClinicTags clinic={clinic} />
            </DataRow>
            <DataRow label="Ciclo">{CYCLE_LABELS[cycle]}</DataRow>
            <DataRow label="Vagas">
              <SeatsInfo clinic={clinic} />
            </DataRow>
            <DataRow label="Cliente desde">
              <SinceInfo clinic={clinic} />
            </DataRow>
          </dl>
        </SectionCard>
      )}
      <SectionCard
        icon="chart"
        title="Uso em números"
        subtitle="Só contagens: a plataforma não vê dados de paciente."
        soon
      >
        <SoonText />
      </SectionCard>
    </>
  );
}

import { Link } from 'react-router';
import { Notice } from '@/components/ui/notice';
import { EmptyState } from '@/components/ui/screen-state';
import { SectionCard, SoonText } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { formatMoney } from '@/lib/format/format';
import {
  momentText,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { historyText } from '@/lib/platform/clinic-history';
import {
  CYCLE_LABELS,
  isBeforePaying,
  planText,
} from '@/lib/platform/clinic-texts';
import type { ClinicDetail } from '@/lib/platform/clinics-api';
import { PRICES_PATH } from '@/lib/platform/paths';
import { platformDate } from '@/lib/platform/platform-days';
import { seatsText } from '@/lib/plan/plan-prices';
import { Detail, SeatsInfo, SinceInfo } from './clinic-summary-tab';
import { AccessHistory } from './access-history';
import { ClinicTags, DataRow } from './platform-parts';

/** "Base R$ 79,90, com 1 vaga · + 3 vagas a mais × R$ 22,90" */
function priceParts({ baseCents, seatCents, seats }: ClinicDetail): string {
  if (baseCents === null || seatCents === null) return '';
  const extra = seats - 1;
  return `Base ${formatMoney(baseCents)}, com 1 vaga${extra > 0 ? ` · + ${seatsText(extra)} a mais × ${formatMoney(seatCents)}` : ''}`;
}

/** A aba "Assinatura e faturas". Só do super admin. */
export function SubscriptionTab({ clinic }: { clinic: ClinicDetail }) {
  const { monthlyCents, cycle, priceChange } = clinic;
  return (
    <>
      <SectionCard
        icon="receipt"
        title="Assinatura"
        subtitle={planText(clinic)}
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
              {isBeforePaying(clinic) && ', ao assinar'}
              <Detail>{priceParts(clinic)}</Detail>
            </DataRow>
          )}
          <DataRow label="Ciclo">{CYCLE_LABELS[cycle]}</DataRow>
          <DataRow label="Cliente desde">
            <SinceInfo clinic={clinic} />
          </DataRow>
        </dl>
        {priceChange && (
          <Notice>
            <strong className="font-semibold">Preço novo agendado.</strong> A
            partir de {platformDate(priceChange.appliesAt)}, Tabela{' '}
            {priceChange.tableNumber}: {formatMoney(priceChange.monthlyCents)}{' '}
            por mês.{' '}
            <Link to={PRICES_PATH} className="font-medium underline">
              Ver em Planos e preços
            </Link>
          </Notice>
        )}
      </SectionCard>
      <SectionCard icon="receipt" title="Faturas" soon>
        <SoonText />
      </SectionCard>
      <SectionCard icon="percent" title="Desconto" soon>
        <SoonText />
      </SectionCard>
      <SectionCard icon="gift" title="Indicações" soon>
        <SoonText />
      </SectionCard>
    </>
  );
}

/** Os chamados, ainda sem dados, e os acessos do suporte. */
export function SupportTab({
  clinic,
  now,
  isSuperAdmin,
}: {
  clinic: ClinicDetail;
  now: number;
  isSuperAdmin: boolean;
}) {
  return (
    <>
      <SectionCard icon="message" title="Chamados" soon>
        <SoonText />
      </SectionCard>
      <SectionCard
        icon="shield"
        title="Acessos do suporte"
        subtitle="Todos ficam na auditoria da clínica e na da plataforma."
      >
        <AccessHistory clinicId={clinic.id} now={now} />
      </SectionCard>
      {isSuperAdmin && (
        <SectionCard icon="pulse" title="Contatos de risco" soon>
          <SoonText />
        </SectionCard>
      )}
    </>
  );
}

export function HistoryTab({
  clinic: { history, timezone },
  now,
}: {
  clinic: ClinicDetail;
  now: number;
}) {
  return (
    <SectionCard
      icon="clock"
      title="Histórico"
      subtitle="Eventos da assinatura e ações da equipe da plataforma, do mais novo para o mais antigo."
    >
      {history.length === 0 ? (
        <EmptyState
          icon="clock"
          tone="info"
          title="Ainda não há nada no histórico."
        />
      ) : (
        <ol className="flex flex-col">
          {history.map((item) => {
            const { title, detail, tone } = historyText(item, timezone);
            return (
              <li
                key={item.id}
                className="flex gap-x-4 gap-y-1 border-b border-overlay-divider py-2.5 text-sm leading-[1.45] last:border-b-0 max-md:flex-col"
              >
                <time
                  dateTime={item.at}
                  className="flex-none text-[13px] text-subtle md:w-[132px]"
                >
                  {momentText(item.at, now, PLATFORM_TIME_ZONE)}
                </time>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 wrap-anywhere">
                  {tone === 'neutral' ? (
                    <strong className="font-semibold">{title}</strong>
                  ) : (
                    <StatusTag
                      tone={tone}
                      className="max-w-full text-[13px] whitespace-normal"
                    >
                      {title}
                    </StatusTag>
                  )}
                  <span className="text-[13px] text-subtle">{detail}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </SectionCard>
  );
}

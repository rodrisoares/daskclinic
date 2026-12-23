import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { useNow } from '@/hooks/use-now';
import { monthName } from '@/lib/home/greeting';
import type { SessionClinic } from '@/lib/session/session-api';
import { Numbers, Row, SoonCard, SoonNumber } from './home-parts';

/*
 * Os cartões de cada papel, na ordem das telas. Cada um é trocado pelo de
 * verdade quando a função dele chega.
 */

const ToDo = () => <SoonCard title="Para agir agora" />;
const FirstSteps = () => <SoonCard title="Primeiros passos" />;
const Birthdays = () => (
  <SoonCard icon="gift" iconTone="rosa" title="Aniversariantes" />
);
const CashDesk = () => (
  <SoonCard icon="wallet" iconTone="success" title="Caixa do dia" />
);
const IdleMoney = () => <SoonCard icon="hourglass" title="Dinheiro parado" />;

const OWNER_NUMBERS = [
  'Atendimentos hoje',
  'Previsto para hoje',
  'Faltas hoje',
  'Atendimentos no mês',
  'Faturamento no mês',
  'Faltas no mês',
];
const RECEPTION_NUMBERS = [
  'Horários hoje',
  'Na clínica agora',
  'Atrasados',
  'Confirmações pendentes',
  'Solicitações online',
  'Esperando cobrança',
];
/** No celular não há o cartão das filas: elas entram nos números. */
const RECEPTION_PHONE_NUMBERS = [
  ...RECEPTION_NUMBERS.slice(0, 5),
  'Pós-atendimento',
  'Lista de espera',
  'Esperando cobrança',
];

export function OwnerCards({ clinic }: { clinic: SessionClinic }) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const month = monthName(useNow(), clinic.timezone);
  const ownAgenda = clinic.alsoAttends && <SoonCard title="Sua agenda hoje" />;
  const numbers = (
    <Numbers label="Números do dia e do mês" titles={OWNER_NUMBERS} />
  );
  if (!isDesktop) {
    return (
      <>
        {ownAgenda}
        <ToDo />
        {numbers}
        <div className="grid grid-cols-2 gap-2">
          <SoonNumber title="Caixa do dia" />
          <SoonNumber title="Avaliações aprovadas" />
        </div>
        <IdleMoney />
        <Birthdays />
        <FirstSteps />
      </>
    );
  }
  const side = (
    <>
      <CashDesk />
      <SoonCard icon="funnel" title="Conversão das avaliações" />
    </>
  );
  return (
    <>
      {numbers}
      <SoonCard icon="target" title={`Metas de ${month}`} />
      <ToDo />
      {ownAgenda ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          {ownAgenda}
          <div className="flex min-w-0 flex-col gap-4">{side}</div>
        </div>
      ) : (
        <Row>{side}</Row>
      )}
      <Row>
        <IdleMoney />
        <Birthdays />
        <FirstSteps />
      </Row>
    </>
  );
}

export function ReceptionCards() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  const contacts = <SoonCard icon="whatsapp" title="Listas de contato" />;
  if (!isDesktop) {
    return (
      <>
        <ToDo />
        <Numbers label="Números de hoje" titles={RECEPTION_PHONE_NUMBERS} />
        <SoonCard title="Agenda de agora" />
        <CashDesk />
        {contacts}
        <Birthdays />
        <FirstSteps />
      </>
    );
  }
  return (
    <>
      <Numbers label="Números de hoje" titles={RECEPTION_NUMBERS} />
      <ToDo />
      <SoonCard title="Agenda de hoje" />
      <Row>
        <CashDesk />
        <SoonCard title="Filas" />
      </Row>
      <Row>
        {contacts}
        <Birthdays />
      </Row>
      <FirstSteps />
    </>
  );
}

export function ProfessionalCards() {
  const isDesktop = useMediaQuery(DESKTOP_QUERY);
  return (
    <>
      <SoonCard
        title="Próximo paciente"
        className="border-t-[5px] border-t-brand md:border-t md:border-l-[6px] md:border-t-surface-border md:border-l-brand"
      />
      <ToDo />
      <SoonCard title="Minha agenda de hoje" />
      {isDesktop && <SoonCard title="Pós-atendimento das suas pacientes" />}
      <SoonCard title="Lista de espera" />
      <Row>
        <SoonCard title="Meus números" />
        <SoonCard title="Meus orçamentos em aberto" />
      </Row>
      <FirstSteps />
    </>
  );
}

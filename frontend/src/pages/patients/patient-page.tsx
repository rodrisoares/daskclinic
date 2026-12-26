import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { DeactivatePatientDialog } from '@/components/patients/deactivate-patient-dialog';
import { EditPatientDialog } from '@/components/patients/edit-patient-dialog';
import { HealthStrip } from '@/components/patients/health-strip';
import { PatientNotices } from '@/components/patients/patient-notices';
import {
  OptInDialog,
  OptOutDialog,
} from '@/components/patients/promotions-dialogs';
import { Icon } from '@/components/icon';
import { LoadFailure } from '@/components/ui/load-failure';
import { EmptyState } from '@/components/ui/screen-state';
import { SoonTag } from '@/components/ui/section-card';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import { TabList } from '@/components/ui/tab-list';
import { tabPanel } from '@/components/ui/tab-panel';
import { useDialog } from '@/hooks/use-dialog';
import { useNotify } from '@/hooks/use-notify';
import { ApiError } from '@/lib/api/api-error';
import type { SectionId } from '@/lib/patients/patient-form';
import { PATIENTS_PATH } from '@/lib/patients/paths';
import { cn } from '@/lib/utils';
import type { PatientView } from '@/lib/patients/patients-api';
import {
  usePatient,
  usePatientActions,
  usePatientTags,
} from '@/lib/patients/use-patients';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import {
  NotesCard,
  PromotionsCard,
  ReferralsCard,
  SoonCard,
  SoonTile,
  WaitingListCard,
} from './patient-cards';
import { PatientDataTab } from './patient-data-tab';
import { PatientHeader } from './patient-header';
import type { PatientRole } from './patient-header';

const TAB_LABELS = {
  resumo: 'Resumo',
  agendamentos: 'Agendamentos',
  ficha: 'Ficha',
  fotos: 'Fotos',
  financeiro: 'Financeiro',
  cobrancas: 'Cobranças',
  pacotes: 'Pacotes',
  termos: 'Termos',
  horarios: 'Horários comigo',
  valores: 'Meus valores',
  dados: 'Dados do cadastro',
};
type TabId = keyof typeof TAB_LABELS;

/** As abas de cada papel. A primeira é a que abre. */
const TABS: Record<PatientRole, readonly TabId[]> = {
  OWNER: [
    ...(['resumo', 'agendamentos', 'ficha', 'fotos'] as const),
    ...(['financeiro', 'pacotes', 'termos', 'dados'] as const),
  ],
  RECEPTION: ['resumo', 'agendamentos', 'cobrancas', 'pacotes', 'dados'],
  PROFESSIONAL: ['ficha', 'horarios', 'valores', 'dados'],
};

const TILES = [
  ...['Próximo horário', 'Saldo pendente', 'Pacote', 'Crédito', 'Presença'],
];
const CARD =
  'flex min-w-0 flex-col rounded-xl border border-surface-border bg-surface';
const TILE_GRID =
  'grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))]';
const COLUMNS =
  'grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))] items-start gap-4';
const COLUMN = 'flex min-w-0 flex-col gap-4';

function SummaryTab({
  patient,
  timeZone,
  role,
  onPromotions,
}: {
  patient: PatientView;
  timeZone: string;
  role: PatientRole;
  onPromotions: () => void;
}) {
  const isOwner = role === 'OWNER';
  const referrals = <ReferralsCard {...{ patient, timeZone }} />;
  const notes = <NotesCard {...{ patient, timeZone }} />;
  const promotions = (
    <PromotionsCard {...{ patient, timeZone }} onChange={onPromotions} />
  );
  return (
    <div className={COLUMNS}>
      <div className={COLUMN}>
        <SoonCard title="Próximos agendamentos" />
        <WaitingListCard
          text={`Quando abrir uma vaga que combina, ${isOwner ? 'a recepção recebe' : 'você recebe'} um aviso no sino.`}
        />
        <SoonCard
          title={
            isOwner ? 'Histórico de atendimentos' : 'Atendimentos anteriores'
          }
        />
        {!isOwner && <SoonCard title="Pós-atendimento" />}
      </div>
      <div className={COLUMN}>
        {isOwner ? (
          <>
            {referrals}
            {notes}
            <SoonCard title="Termos" />
            {promotions}
          </>
        ) : (
          <>
            <SoonCard title="A receber" />
            <SoonCard title="Termos" />
            {promotions}
            {notes}
            {referrals}
          </>
        )}
      </div>
    </div>
  );
}

function PatientArea({
  patient,
  timeZone,
  role,
}: {
  patient: PatientView;
  timeZone: string;
  role: PatientRole;
}) {
  const [params, setParams] = useSearchParams();
  const notify = useNotify();
  const { reactivate } = usePatientActions();
  const canEdit = role !== 'PROFESSIONAL';
  const clinicTags = usePatientTags(canEdit);
  const [reactivating, setReactivating] = useState(false);
  const editing = useDialog<SectionId>();
  const deactivating = useDialog();
  const promotions = useDialog<PatientView['promotions'] | 'OUT'>();
  const areaRef = useRef<HTMLDivElement>(null);
  const tabs = TABS[role];
  const tab = tabs.find((id) => id === params.get('aba')) ?? tabs[0];
  const openTab = (id: TabId) =>
    setParams(id === tabs[0] ? {} : { aba: id }, {
      replace: true,
      preventScrollReset: true,
    });
  // O botão que abriu a janela some, e o foco precisa de um lugar.
  const focusArea = () => areaRef.current?.focus({ preventScroll: true });
  const edit = () => editing.show('identification');

  return (
    <div
      ref={areaRef}
      tabIndex={-1}
      role="group"
      aria-label={patient.name}
      className="flex min-w-0 flex-col gap-3.5 outline-none"
    >
      <Breadcrumb current={patient.name} />
      <PatientHeader
        {...{ patient, timeZone, role, reactivating }}
        onEdit={edit}
        onDeactivate={() => deactivating.show(true)}
        onReactivate={() => {
          setReactivating(true);
          reactivate(patient.id)
            .then(() => {
              focusArea();
              notify.success(`${patient.name}: cadastro reativado.`);
            })
            .catch(notify.apiError)
            .finally(() => setReactivating(false));
        }}
      />
      <HealthStrip
        health={patient.health}
        onFill={canEdit ? () => editing.show('health') : undefined}
      />
      <PatientNotices
        {...{ patient, canEdit }}
        showDuplicates={role === 'OWNER'}
        guardianPhone={patient.guardian?.phone}
        onEdit={edit}
      />
      {canEdit ? (
        <div className={TILE_GRID}>
          {TILES.map((title) => (
            <SoonTile key={title} title={title} />
          ))}
        </div>
      ) : (
        <p className="flex items-start gap-2 px-1 text-[13px] leading-[1.45] text-label">
          <Icon name="lock" size={14} strokeWidth={2} className="mt-0.5" />O
          cadastro é só para consulta. Para corrigir um dado, peça à recepção.
        </p>
      )}
      <section aria-label="Partes da página" className={CARD}>
        {!canEdit && (
          <div className="px-4 pt-4">
            <WaitingListCard text="Você vê só quem espera por você." />
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-2 border-b border-surface-border px-3">
          <TabList
            scrolls
            label="Seções do paciente"
            tabs={tabs.map((id) => ({ id, label: TAB_LABELS[id] }))}
            current={tab}
            onChange={openTab}
          />
          {role === 'RECEPTION' && (
            <span className="ml-auto flex items-start gap-1.5 px-1 py-2 text-[13px] text-subtle">
              <Icon name="lock" size={14} strokeWidth={2} className="mt-0.5" />
              Ficha, fotos e o texto dos termos ficam só com os donos e os
              profissionais de cada paciente
            </span>
          )}
        </div>
        <div {...tabPanel(tab)} className="flex min-w-0 flex-col gap-4 p-4">
          {tab === 'resumo' ? (
            <SummaryTab
              {...{ patient, timeZone, role }}
              onPromotions={() => promotions.show(patient.promotions ?? 'OUT')}
            />
          ) : tab === 'dados' ? (
            <PatientDataTab
              {...{ patient, timeZone }}
              withNotes={!canEdit}
              onEdit={canEdit ? edit : undefined}
            />
          ) : (
            <EmptyState
              icon="clock"
              tone="info"
              title={TAB_LABELS[tab]}
              description="Ainda não disponível nesta versão."
              action={<SoonTag />}
            />
          )}
        </div>
      </section>
      {editing.target && (
        <EditPatientDialog
          key={`edit-${editing.round}`}
          {...editing.props}
          target={patient}
          // Sem a lista da clínica, valem as do próprio cadastro.
          tags={
            clinicTags.data?.tags ??
            patient.tags.map((tag) => ({ ...tag, patients: 1 }))
          }
          timeZone={timeZone}
          startAt={editing.target}
        />
      )}
      {deactivating.target && (
        <DeactivatePatientDialog
          key={`deactivate-${deactivating.round}`}
          {...deactivating.props}
          patient={patient}
          onDone={focusArea}
        />
      )}
      {promotions.target === 'OUT' ? (
        <OptOutDialog
          key={`out-${promotions.round}`}
          {...{ ...promotions.props, patient }}
        />
      ) : (
        promotions.target && (
          <OptInDialog
            key={`in-${promotions.round}`}
            {...{ ...promotions.props, patient, timeZone }}
            promotions={promotions.target}
          />
        )
      )}
    </div>
  );
}

const Breadcrumb = ({ current }: { current?: string }) => (
  <nav aria-label="Você está em" className="text-[13px] text-subtle">
    <Link
      to={PATIENTS_PATH}
      className="font-medium text-link hover:underline max-md:inline-block max-md:py-2.5"
    >
      Pacientes
    </Link>
    {current && (
      <>
        {' › '}
        <span aria-current="page" className="wrap-anywhere">
          {current}
        </span>
      </>
    )}
  </nav>
);

/** As alturas de cada papel: o cabeçalho, a faixa das alergias e as abas. */
const LOADING_SIZES: Record<PatientRole, [string, string, string]> = {
  OWNER: [
    'h-[315px] md:h-[174px] xl:h-[140px] min-[87.5rem]:h-[120px]',
    'h-8 md:h-[22px]',
    'h-[1000px] md:h-[868px] xl:h-[580px]',
  ],
  RECEPTION: [
    'h-[419px] md:h-[220px] xl:h-[174px]',
    'h-8 md:h-[22px]',
    'h-[1250px] md:h-[1090px] xl:h-[680px]',
  ],
  PROFESSIONAL: [
    'h-[169px] md:h-[148px] lg:h-[94px]',
    'h-[71px] md:h-[52px]',
    'h-[440px] md:h-[388px]',
  ],
};

function Loading({ role }: { role: PatientRole }) {
  const [header, health, card] = LOADING_SIZES[role];
  return (
    <>
      <Breadcrumb />
      <LoadingLabel />
      <Skeleton className={cn('rounded-xl', header)} />
      <Skeleton className={cn('rounded-[10px]', health)} />
      {role !== 'PROFESSIONAL' && (
        <div className={TILE_GRID}>
          {TILES.map((title) => (
            <Skeleton key={title} className="h-[74px] rounded-xl" />
          ))}
        </div>
      )}
      <Skeleton className={cn('rounded-xl', card)} />
    </>
  );
}

function PatientLoader({
  id,
  timeZone,
  role,
}: {
  id: string;
  timeZone: string;
  role: PatientRole;
}) {
  const query = usePatient(id);
  const { data, error } = query;
  if (data) return <PatientArea patient={data} {...{ timeZone, role }} />;
  const isMissing =
    error instanceof ApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_ERROR');
  return (
    <div className="flex min-w-0 flex-col gap-3.5">
      {isMissing ? (
        <>
          <Breadcrumb />
          <div className={CARD}>
            <EmptyState
              icon="patients"
              tone="info"
              title="Este paciente não foi encontrado"
              action={
                <Link
                  to={PATIENTS_PATH}
                  className="text-sm font-medium text-link underline hover:no-underline max-md:py-3"
                >
                  Voltar para a lista de pacientes
                </Link>
              }
            />
          </div>
        </>
      ) : query.isError ? (
        <>
          <Breadcrumb />
          <LoadFailure query={query} />
        </>
      ) : (
        <Loading role={role} />
      )}
    </div>
  );
}

/** Pacientes › um paciente. As abas e os botões mudam com o papel. */
export function PatientPage() {
  const { patientId = '' } = useParams();
  const clinic = activeClinicOf(useSession().session);
  if (!clinic) return null;
  return (
    <PatientLoader
      key={`${clinic.id}-${patientId}`}
      id={patientId}
      timeZone={clinic.timezone}
      role={clinic.role}
    />
  );
}

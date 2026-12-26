import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { DraftTextField } from '@/components/form/draft-text-field';
import { FieldHint } from '@/components/form/field';
import { Icon } from '@/components/icon';
import { ProfessionalAvatar } from '@/components/professionals/professional-avatar';
import { ProfessionalPhotoControl } from '@/components/professionals/professional-photo';
import { DayRow } from '@/components/settings/day-row';
import type { DayTexts } from '@/components/settings/day-row';
import { SaveChanges } from '@/components/settings/save-changes';
import { OwnersOnly, SettingsPage } from '@/components/settings/settings-page';
import { WriteSwitch } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { SectionCard, SoonText } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { useMediaQuery, WIDE_QUERY } from '@/hooks/use-media-query';
import { formatDate, formatMoney } from '@/lib/format/format';
import { clockTime } from '@/lib/notifications/notification-times';
import { PROFESSIONALS_PATH } from '@/lib/professionals/paths';
import {
  EMPTY_PROFESSIONAL_DRAFT,
  professionalDraft,
} from '@/lib/professionals/professional-draft';
import type {
  ProfessionalDraft,
  ProfessionalFields,
} from '@/lib/professionals/professional-draft';
import {
  colorOptions,
  professionalRole,
  shortName,
} from '@/lib/professionals/professional-texts';
import { professionalsApi } from '@/lib/professionals/professionals-api';
import type {
  Professional,
  ProfessionalsView,
} from '@/lib/professionals/professionals-api';
import {
  clinicWeekText,
  defaultDay,
  scheduleProblem,
} from '@/lib/professionals/schedule';
import {
  useProfessionals,
  useSaveProfessionals,
} from '@/lib/professionals/use-professionals';
import { SERVICES_PATH } from '@/lib/services/paths';
import { countText } from '@/lib/services/service-texts';
import { joinNames } from '@/lib/session/person';
import { useReadOnly } from '@/lib/subscription/read-only';
import { cn } from '@/lib/utils';
import { PlaceholderPage } from '@/pages/placeholder-page';

const PARENT = { label: 'Profissionais', to: PROFESSIONALS_PATH };

const SCHEDULE_DAY: DayTexts = {
  toggle: 'atende',
  on: 'Atende',
  off: 'Não atende',
  verbs: ['começa', 'termina'],
};

const OwnersTag = () => (
  <StatusTag>
    <Icon name="lock" size={12} strokeWidth={2} />
    Só donos
  </StatusTag>
);

const inlineLink = 'font-medium text-link hover:underline';

/** O preço e a duração próprios, ao lado do serviço. */
function ownText(
  { services }: ProfessionalsView,
  serviceId: string,
  professionalId: string,
): string {
  const own = services
    .find(({ id }) => id === serviceId)
    ?.own.find((item) => item.professionalId === professionalId);
  return [
    own?.priceCents != null && formatMoney(own.priceCents),
    own?.durationMinutes != null && `${own.durationMinutes} min`,
  ]
    .filter(Boolean)
    .join(', ');
}

function Services({
  view,
  professional,
  performs,
  readOnly,
  count,
  onChange,
}: {
  view: ProfessionalsView;
  professional: Professional;
  performs: (id: string) => boolean;
  readOnly: boolean;
  count: number;
  onChange: (id: string, on: boolean) => void;
}) {
  const active = view.services.filter(({ isActive }) => isActive);
  const groups = view.categories
    .map(({ id, name }) => ({
      id,
      name,
      services: active.filter(({ categoryId }) => categoryId === id),
    }))
    .filter(({ services }) => services.length > 0);
  return (
    <SectionCard
      icon="checklist"
      title="Serviços que realiza"
      action={<OwnersTag />}
    >
      <p className="-mt-1 text-[13px] leading-[1.45] text-subtle">
        Só dá para agendar nos serviços marcados. Preço e duração próprios ficam
        em cada{' '}
        <Link to={SERVICES_PATH} className={inlineLink}>
          serviço
        </Link>
        .
      </p>
      {active.length === 0 && (
        <p className="text-sm text-label">
          A clínica ainda não tem serviços ativos.
        </p>
      )}
      {groups.map(({ id, name, services }) => (
        <fieldset
          key={id}
          disabled={readOnly}
          className="flex min-w-0 flex-col gap-1.5"
        >
          <legend className="pb-1 text-[13px] font-semibold wrap-anywhere text-label">
            {name}
          </legend>
          <div className="flex flex-wrap gap-2">
            {services.map((service) => {
              const on = performs(service.id);
              const own = ownText(view, service.id, professional.id);
              return (
                <label
                  key={service.id}
                  className={cn(
                    'inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-[22px] border py-1.5 pr-3 pl-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-focus-ring has-disabled:cursor-not-allowed md:min-h-9',
                    on
                      ? 'border-info-soft-border bg-info-soft'
                      : 'border-button-secondary-border dark:border-input-border/60 bg-surface',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={({ target }) =>
                      onChange(service.id, target.checked)
                    }
                    className="size-4 flex-none cursor-pointer accent-brand outline-none disabled:cursor-not-allowed"
                  />
                  <span className="min-w-0 wrap-anywhere">
                    {service.name}
                    {on && own && (
                      <span className="text-xs text-info-text">
                        {' '}
                        · {own} com {shortName(professional.displayName)}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {active.length > 0 && count === 0 && (
        <Notice tone="warning">
          Nenhum serviço marcado: assim, não dá para agendar com esta pessoa.
        </Notice>
      )}
    </SectionCard>
  );
}

function AgendaColor({
  view,
  professional,
  value,
  readOnly,
  onChange,
}: {
  view: ProfessionalsView;
  professional: Professional;
  value: string;
  readOnly: boolean;
  onChange: (hex: string) => void;
}) {
  const options = colorOptions(view.professionals, professional);
  const usedBy = options.find(({ hex }) => hex === value)?.usedBy ?? [];
  return (
    <SectionCard icon="palette" title="Cor na agenda" action={<OwnersTag />}>
      <fieldset
        disabled={readOnly}
        aria-label="Cor na agenda"
        className="grid min-w-0 grid-cols-1 gap-2 min-[360px]:grid-cols-2 md:grid-cols-3"
      >
        {options.map(({ hex, name, text, note }) => {
          const on = hex === value;
          return (
            <button
              key={hex}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(hex)}
              className={cn(
                'flex min-h-11 min-w-0 items-center gap-2 rounded-xl border bg-surface py-1 pr-2.5 pl-1.5 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity)',
                on
                  ? 'border-brand inset-ring inset-ring-brand'
                  : 'border-button-secondary-border dark:border-input-border/60',
              )}
            >
              <span
                aria-hidden="true"
                style={{ background: hex, color: text }}
                className="flex size-6 flex-none items-center justify-center rounded-full font-bold"
              >
                {on && '✓'}
              </span>
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="font-medium">{name}</span>
                <span className="text-xs wrap-anywhere text-subtle">
                  {note}
                </span>
              </span>
            </button>
          );
        })}
      </fieldset>
      {usedBy.length > 0 && (
        <Notice tone="warning">
          Essa cor já é de {joinNames(usedBy)}. Na agenda, ficam iguais.
        </Notice>
      )}
    </SectionCard>
  );
}

const Chip = ({ children }: { children: ReactNode }) => (
  <StatusTag className="px-2.5">{children}</StatusTag>
);

function ProfessionalForm({
  view,
  professional,
  timeZone,
}: {
  view: ProfessionalsView;
  professional: Professional;
  timeZone: string;
}) {
  const { isReadOnly } = useReadOnly();
  const save = useSaveProfessionals();
  const [draft, setDraft] = useState<ProfessionalDraft>(
    EMPTY_PROFESSIONAL_DRAFT,
  );
  const { fields, errors, week, changedDays, performs, serviceCount, ...rest } =
    professionalDraft(view, professional, draft);
  const { id, isMe, showOnline } = professional;
  const set = (next: Partial<ProfessionalFields>) =>
    setDraft((before) => ({
      ...before,
      fields: { ...before.fields, ...next },
    }));
  const first = shortName(professional.displayName);
  const editable = (
    <StatusTag tone="success">
      {isMe ? 'Também em Meu perfil' : 'A pessoa também edita'}
    </StatusTag>
  );

  return (
    <>
      <div
        style={{ borderLeftColor: fields.color }}
        className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[14px] border border-l-[6px] border-surface-border bg-surface px-4 py-4 md:px-5"
      >
        <ProfessionalAvatar
          professional={{ ...professional, color: fields.color }}
          className="size-14 font-heading text-[19px]"
        />
        <div className="flex min-w-0 flex-1 basis-52 flex-col gap-1">
          <span className="font-heading text-[19px] leading-[1.3] font-semibold wrap-anywhere">
            {fields.displayName.trim() || professional.displayName}
          </span>
          <span className="text-sm wrap-anywhere text-subtle">
            {professionalRole(professional)} · conta desde{' '}
            {formatDate(clockTime(professional.joinedAt, timeZone))}
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusTag tone="info">
            {countText(serviceCount, 'serviço', 'serviços')}
          </StatusTag>
          <Chip>{fields.showOnline ? 'No link público' : 'Fora do link'}</Chip>
        </div>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Notice tone="success">
          <strong className="font-semibold">
            {isMe
              ? 'Você edita também em Meu perfil:'
              : `${first} edita em Meu perfil:`}
          </strong>{' '}
          foto, nome de exibição, especialidade, registro no conselho e a grade
          de horários, sempre dentro do horário da clínica. Você também pode
          mudar aqui.
        </Notice>
        <Notice className="border-surface-border bg-surface-raised text-label">
          <strong className="font-semibold">Só os donos mudam:</strong> os
          serviços que realiza, a sala preferida, a comissão, a cor na agenda e
          se aparece no link público.
        </Notice>
      </div>
      <SectionCard
        icon="person"
        title="Perfil profissional"
        action={editable}
        actionBelow
      >
        <ProfessionalPhotoControl
          professional={{ ...professional, color: fields.color }}
          hint={
            professional.photo
              ? 'Aparece na agenda e no link público.'
              : `Sem foto: a agenda e o link mostram as iniciais.${isMe ? '' : ' A pessoa pode enviar pelo celular.'}`
          }
          onSend={(image) => save(() => professionalsApi.sendPhoto(id, image))}
          onRemove={() => save(() => professionalsApi.removePhoto(id))}
        />
        <fieldset
          disabled={isReadOnly}
          className="grid min-w-0 gap-3.5 md:grid-cols-2"
        >
          <DraftTextField
            label="Nome de exibição"
            value={fields.displayName}
            error={errors.displayName}
            hint="Como as pacientes veem no link público e nos termos."
            className="md:col-span-2"
            onChange={(displayName) => set({ displayName })}
          />
          <DraftTextField
            label="Especialidade"
            value={fields.specialty}
            error={errors.specialty}
            onChange={(specialty) => set({ specialty })}
          />
          <DraftTextField
            label="Registro no conselho"
            value={fields.council}
            error={errors.council}
            placeholder="Ex.: CRBM 12345, COREN 123456"
            onChange={(council) => set({ council })}
          />
        </fieldset>
        {professional.missingCouncil && (
          <Notice tone="warning">
            Sem registro no conselho. Ele sai nos termos assinados.
          </Notice>
        )}
      </SectionCard>
      <SectionCard
        icon="calendar"
        title="Grade de horários"
        action={editable}
        actionBelow
      >
        <ul className="flex flex-col">
          {week.map((day) => {
            const clinic = view.clinicWeek[day.weekday - 1].periods;
            return (
              <DayRow
                key={day.weekday}
                day={day}
                texts={SCHEDULE_DAY}
                problem={scheduleProblem(day.periods, clinic)}
                newDay={defaultDay(clinic)}
                locked={clinic.length === 0 ? 'Clínica fechada' : undefined}
                isChanged={changedDays.has(day.weekday)}
                readOnly={isReadOnly}
                onChange={(periods) =>
                  setDraft((before) => ({
                    ...before,
                    week: { ...before.week, [day.weekday]: periods },
                  }))
                }
              />
            );
          })}
        </ul>
        <p className="text-xs leading-[1.45] text-subtle">
          Horário da clínica: {clinicWeekText(view.clinicWeek)} (
          <Link to="/app/configuracoes/horarios" className={inlineLink}>
            Horários
          </Link>
          ). A grade não passa disso.
        </p>
      </SectionCard>
      <Services
        view={view}
        professional={professional}
        performs={performs}
        readOnly={isReadOnly}
        count={serviceCount}
        onChange={(service, on) =>
          setDraft((before) => ({
            ...before,
            services: { ...before.services, [service]: on },
          }))
        }
      />
      <SectionCard
        icon="door"
        title="Sala preferida"
        subtitle="Quando o serviço aceita mais de uma sala, a agenda escolhe esta primeiro, se estiver livre."
        soon
      >
        <SoonText />
      </SectionCard>
      <SectionCard icon="wallet" title="Comissão" soon>
        <SoonText />
      </SectionCard>
      <AgendaColor
        view={view}
        professional={professional}
        value={fields.color}
        readOnly={isReadOnly}
        onChange={(color) => set({ color })}
      />
      <SectionCard icon="globe" title="Link público" action={<OwnersTag />}>
        <div className="flex items-start gap-3 py-1">
          <WriteSwitch
            id="aparece-no-link"
            on={fields.showOnline}
            aria-describedby="aparece-no-link-dica"
            onClick={() => set({ showOnline: !fields.showOnline })}
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <label
              htmlFor="aparece-no-link"
              className="cursor-pointer text-sm font-medium"
            >
              Aparece no link público
            </label>
            <FieldHint id="aparece-no-link-dica">
              {fields.showOnline
                ? 'Aparece para as pacientes escolherem no link.'
                : 'Não aparece no link; só a equipe agenda.'}
            </FieldHint>
          </div>
        </div>
        {fields.showOnline && !showOnline && serviceCount === 0 && (
          <Notice tone="warning">
            Sem serviços marcados, não há o que escolher no link.
          </Notice>
        )}
        <p className="text-xs leading-[1.45] text-subtle">
          Com &quot;Qualquer profissional&quot;, o sistema escolhe, entre as
          pessoas livres que fazem o serviço, a que tem menos agendamentos no
          dia.
        </p>
      </SectionCard>
      <SaveChanges
        changes={rest.rows}
        effects={rest.effects}
        acknowledge=""
        blocked={rest.blocked}
        onSave={async () => {
          await save(() => professionalsApi.save(id, rest.changes));
          setDraft(EMPTY_PROFESSIONAL_DRAFT);
          return true;
        }}
        savedMessage={`Perfil de ${fields.displayName.trim()} salvo. A mudança fica na auditoria.`}
        onDiscard={() => setDraft(EMPTY_PROFESSIONAL_DRAFT)}
      />
    </>
  );
}

const SKELETON = {
  mobile: [124, 188, 495, 1185, 856, 130, 100, 228, 194],
  // Em celulares estreitos, os dois primeiros blocos quebram mais linhas.
  narrow: [137, 188, 514, 1185, 972, 149, 100, 242, 211],
  tiny: [185, 226, 531, 1185, 1095, 149, 100, 396, 211],
  tablet: [90, 131, 319, 844, 525, 115, 104, 180, 180],
  desktop: [90, 60, 319, 566, 393, 115, 104, 180, 163],
};

function OwnerProfessionalPage({
  id,
  timeZone,
}: {
  id: string;
  timeZone: string;
}) {
  const query = useProfessionals();
  const isWide = useMediaQuery(WIDE_QUERY);
  const isNarrow = useMediaQuery('(max-width: 379px)');
  const isTiny = useMediaQuery('(max-width: 339px)');
  const mobile = isTiny ? 'tiny' : isNarrow ? 'narrow' : 'mobile';
  const professional = query.data?.professionals.find((one) => one.id === id);
  // Quem perdeu a agenda sai da lista, mesmo com a tela aberta.
  if (query.data && !professional) return <PlaceholderPage missing />;
  const about =
    professional?.role === 'OWNER'
      ? 'Dono(a) que também atende. O perfil e a grade também ficam em Meu perfil.'
      : 'Profissional. O que a própria pessoa muda em Meu perfil aparece marcado; o resto fica com os donos.';
  return (
    <SettingsPage
      title={professional?.displayName ?? 'Profissional'}
      parent={PARENT}
      description={about}
      query={query}
      skeleton={{
        mobile: SKELETON[mobile],
        desktop: isWide ? SKELETON.desktop : SKELETON.tablet,
      }}
    >
      {(view) =>
        professional && (
          <ProfessionalForm
            view={view}
            professional={professional}
            timeZone={timeZone}
          />
        )
      }
    </SettingsPage>
  );
}

/** Configurações › Profissionais › uma pessoa. */
export function ProfessionalPage() {
  const { professionalId = '' } = useParams();
  return (
    <OwnersOnly>
      {({ timezone }) => (
        <OwnerProfessionalPage
          key={professionalId}
          id={professionalId}
          timeZone={timezone}
        />
      )}
    </OwnersOnly>
  );
}

import { Popover } from '@base-ui/react/popover';
import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { FloatingPanel } from '@/components/layout/floating-panel';
import { WriteButton } from '@/components/subscription/write-button';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { SoonTag } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import { usePanelOpen } from '@/hooks/use-panel-open';
import { applyMask } from '@/lib/format/masks';
import {
  ageText,
  allergiesText,
  profileText,
  tagNames,
} from '@/lib/patients/patient-texts';
import type { PatientView } from '@/lib/patients/patients-api';
import { initialsOf, personColor } from '@/lib/session/person';

export type PatientRole = 'OWNER' | 'RECEPTION' | 'PROFESSIONAL';

interface HeaderProps {
  patient: PatientView;
  timeZone: string;
  role: PatientRole;
  reactivating: boolean;
  onEdit: () => void;
  onDeactivate: () => void;
  onReactivate: () => void;
}

const SoonButton = ({
  primary = false,
  children,
}: {
  primary?: boolean;
  children: ReactNode;
}) => (
  <Button variant={primary ? 'primary' : 'secondary'} size="md" disabled>
    {children} <SoonTag />
  </Button>
);

const ITEM =
  'flex w-full flex-col items-start gap-0.5 rounded-md px-3 py-2.5 text-left -outline-offset-2';

const SoonItem = ({ title, detail }: { title: string; detail: string }) => (
  <li>
    <button type="button" disabled className={`${ITEM} cursor-not-allowed`}>
      <span className="flex flex-wrap items-center gap-2 text-sm font-medium text-subtle">
        {title} <SoonTag />
      </span>
      <span className="text-xs text-subtle">{detail}</span>
    </button>
  </li>
);

/** O que só os donos fazem, e Desativar. */
function MoreActions({
  isActive,
  onDeactivate,
}: {
  isActive: boolean;
  onDeactivate: () => void;
}) {
  const [open, setOpen] = usePanelOpen();
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        className={buttonStyles({ variant: 'secondary', size: 'md' })}
      >
        Mais ações
        <Icon name="chevronDown" size={16} />
      </Popover.Trigger>
      <FloatingPanel
        label="Mais ações"
        align="end"
        sideOffset={6}
        className="w-[300px]"
      >
        <ul className="flex flex-col gap-px">
          <SoonItem
            title="Lançar pacote trazido"
            detail="Pacote comprado no sistema antigo"
          />
          <li aria-hidden="true" className="my-1 h-px bg-overlay-divider" />
          <SoonItem
            title="Exportar os dados"
            detail="Cópia para entregar à pessoa (LGPD)"
          />
          {isActive && (
            <li>
              <WriteButton
                variant="link"
                className="h-auto w-full flex-wrap justify-start gap-x-1.5 gap-y-0.5 rounded-md px-3 py-2.5 text-left whitespace-normal text-foreground -outline-offset-2 hover:bg-nav-hover hover:no-underline"
                onClick={() => {
                  setOpen(false);
                  onDeactivate();
                }}
              >
                Desativar paciente
                <span className="basis-full text-xs font-normal text-subtle">
                  Sai da lista de ativos; dá para reativar
                </span>
              </WriteButton>
            </li>
          )}
          <li aria-hidden="true" className="my-1 h-px bg-overlay-divider" />
          <SoonItem
            title="Anonimizar (LGPD)"
            detail="Irreversível. Só os donos podem fazer."
          />
        </ul>
      </FloatingPanel>
    </Popover.Root>
  );
}

/** Quem é o paciente e o que dá para fazer, conforme o papel. */
export function PatientHeader({
  patient,
  timeZone,
  role,
  reactivating,
  onEdit,
  onDeactivate,
  onReactivate,
}: HeaderProps) {
  const { name, contactPhone, phone, cpf, email, isActive } = patient;
  // No celular, o título da página é o do topo.
  const Title = useMediaQuery(DESKTOP_QUERY) ? 'h1' : 'h2';
  const isProfessional = role === 'PROFESSIONAL';
  const allergies = allergiesText(patient.health);
  const phoneText = contactPhone
    ? `${applyMask('phone', contactPhone)}${phone ? '' : ' (responsável)'}`
    : 'Celular não informado';
  const tags = [
    ...(isActive ? [] : ['Inativo']),
    // A faixa do duplicado é só dos donos.
    ...(role !== 'OWNER' && patient.duplicates.length > 0
      ? ['Possível duplicado']
      : []),
    ...(isProfessional ? [] : tagNames(patient)),
  ];
  return (
    <section
      aria-label="Paciente"
      className="flex flex-wrap items-start gap-4 rounded-xl border border-surface-border bg-surface px-4 py-[18px] md:px-5"
    >
      <div className="flex min-w-0 flex-[1_1_380px] items-start gap-3.5 md:gap-4">
        <UserAvatar
          initials={initialsOf(name)}
          color={personColor(patient.id)}
          className="size-11 text-[15px] md:size-14 md:text-[19px]"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Title className="font-heading text-xl leading-tight font-semibold wrap-anywhere md:text-2xl">
              {name}
            </Title>
            {tags.map((tag) => (
              <StatusTag
                key={tag}
                className="max-w-full rounded-md px-2 font-normal whitespace-normal"
              >
                <span className="min-w-0 wrap-anywhere">{tag}</span>
              </StatusTag>
            ))}
          </div>
          {isProfessional ? (
            <p className="text-sm wrap-anywhere text-label">
              {[
                patient.age !== null && ageText(patient.age),
                phoneText,
                allergies && `alergia a ${allergies}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : (
            <>
              <p className="text-sm text-label">
                {profileText(patient, timeZone)}
              </p>
              <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-label">
                <span>{phoneText}</span>
                {email && <span className="wrap-anywhere">{email}</span>}
                <span>
                  {cpf ? `CPF ${applyMask('cpf', cpf)}` : 'CPF não informado'}
                </span>
              </p>
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>button]:h-11 max-md:[&>button]:flex-[1_1_auto]">
        <SoonButton primary>
          <Icon name="plus" size={16} strokeWidth={2} />
          {isProfessional ? 'Agendar comigo' : 'Agendar'}
        </SoonButton>
        {role === 'RECEPTION' && (
          <>
            <SoonButton>Cobrar</SoonButton>
            <SoonButton>
              <Icon name="phone" size={16} strokeWidth={2} />
              Modo paciente
            </SoonButton>
          </>
        )}
        {!isProfessional && (
          <WriteButton variant="secondary" size="md" onClick={onEdit}>
            Editar
          </WriteButton>
        )}
        {!isProfessional && !isActive && (
          <WriteButton
            variant="secondary"
            size="md"
            loading={reactivating}
            loadingText="Reativando..."
            onClick={onReactivate}
          >
            Reativar
          </WriteButton>
        )}
        {role === 'RECEPTION' && isActive && (
          <WriteButton variant="secondary" size="md" onClick={onDeactivate}>
            Desativar
          </WriteButton>
        )}
        {role === 'OWNER' && (
          <MoreActions isActive={isActive} onDeactivate={onDeactivate} />
        )}
      </div>
    </section>
  );
}

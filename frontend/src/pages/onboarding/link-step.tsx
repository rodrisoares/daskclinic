import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { SoonTag } from '@/components/ui/section-card';
import { PUBLIC_HOST } from '@/lib/clinic-settings/clinic-profile';
import type { OnboardingView } from '@/lib/onboarding/onboarding-api';
import { freeText, weekGroups } from '@/lib/onboarding/onboarding-drafts';
import { seatsText } from '@/lib/plan/plan-prices';
import { CLINIC_TYPES } from '@/lib/platform/clinic-texts';
import { colorName, countText } from '@/lib/services/service-texts';

const LINK_BUTTONS: { icon: IconName; label: string }[] = [
  { icon: 'copy', label: 'Copiar o link' },
  { icon: 'whatsapp', label: 'Enviar no WhatsApp' },
  { icon: 'link', label: 'Ver a página' },
];

/** O que ficou salvo em cada passo. */
function summaryOf({
  clinic,
  week,
  attending,
  services,
  seats,
  invites,
}: OnboardingView): { label: string; value: string; step: number }[] {
  const { alsoAttends, displayName, specialty, color } = attending;
  const online = services.filter(({ isActive }) => isActive).length;
  const owners = invites.filter(({ role }) => role === 'OWNER').length;
  const used = seats.others.length + (alsoAttends ? 1 : 0);
  return [
    {
      label: 'Tipo',
      value: clinic.type ? CLINIC_TYPES[clinic.type] : '',
      step: 1,
    },
    {
      label: 'Clínica',
      value: clinic.name + (clinic.instagram ? ` · @${clinic.instagram}` : ''),
      step: 2,
    },
    {
      label: 'Horário',
      value: weekGroups(week, '–')
        .map(
          ({ label, hours }) => `${label.toLowerCase()} ${hours.toLowerCase()}`,
        )
        .join(' · '),
      step: 3,
    },
    {
      label: 'Você atende',
      value: alsoAttends
        ? `Sim, como ${displayName}${specialty ? ` · ${specialty}` : ''} · cor ${colorName(color).toLowerCase()} na agenda`
        : 'Não',
      step: 4,
    },
    {
      label: 'Serviços',
      value: countText(online, 'serviço ativo', 'serviços ativos'),
      step: 5,
    },
    {
      label: 'Equipe',
      value:
        invites.length === 0
          ? 'Nenhum convite por enquanto'
          : countText(invites.length, 'convite enviado', 'convites enviados') +
            (owners > 0 ? ` (${owners} como dono(a))` : ''),
      step: 6,
    },
    {
      label: 'Vagas',
      value: `${used} de ${seatsText(seats.total)} em uso · ${freeText(seats.total - used)}`,
      step: 6,
    },
  ];
}

export const LinkStep = ({
  view,
  onGo,
}: {
  view: OnboardingView;
  onGo: (step: number) => void;
}) => (
  <>
    <div className="flex flex-col gap-1.5 rounded-[14px] border border-info-soft-border bg-info-soft p-4">
      <span className="text-[13px] font-medium text-info-text">
        Seu link de agendamento
      </span>
      <span className="font-heading text-lg leading-tight font-semibold wrap-anywhere text-brand-soft-text sm:text-[22px]">
        {PUBLIC_HOST}
        <wbr />
        {view.clinic.slug}
      </span>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        {LINK_BUTTONS.map(({ icon, label }) => (
          <Button
            key={label}
            variant="secondary"
            disabled
            className="max-md:h-11"
          >
            <Icon name={icon} size={18} strokeWidth={2} />
            {label}
          </Button>
        ))}
        <SoonTag />
      </div>
    </div>
    <ul className="flex flex-col rounded-xl border border-surface-border">
      {summaryOf(view).map(({ label, value, step }) => (
        <li
          key={label}
          className="flex items-center gap-x-3 border-t border-overlay-divider px-3.5 py-2.5 first:border-t-0"
        >
          <span
            aria-hidden="true"
            className="flex size-[22px] flex-none items-center justify-center rounded-full bg-[#15803d] text-white"
          >
            <Icon name="check" size={13} strokeWidth={3} />
          </span>
          <span className="flex min-w-0 flex-1 gap-x-3 max-sm:flex-col">
            <span className="text-[13px] text-label sm:w-[110px] sm:flex-none sm:leading-5">
              {label}
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">
              {value}
            </span>
          </span>
          <button
            type="button"
            aria-label={`Mudar ${label}`}
            onClick={() => onGo(step)}
            className="min-h-7 flex-none text-[13px] font-medium text-link underline hover:no-underline max-md:min-h-11"
          >
            Mudar
          </button>
        </li>
      ))}
    </ul>
  </>
);

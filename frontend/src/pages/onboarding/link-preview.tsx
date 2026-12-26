import type { ReactNode } from 'react';
import { brandColorInfo } from '@/lib/clinic-settings/brand-color';
import { logoUrl } from '@/lib/clinic-settings/clinic-settings-api';
import type { WeekDay } from '@/lib/clinic-settings/clinic-settings-api';
import { formatMoney } from '@/lib/format/format';
import { useImage } from '@/lib/images/use-image';
import { weekGroups } from '@/lib/onboarding/onboarding-drafts';
import { clinicInitials, initialsOf } from '@/lib/session/person';

export interface PreviewData {
  name: string;
  type: string;
  address: string;
  instagram: string;
  brandColor: string;
  logoVersion: string | null;
  services: { name: string; minutes: number; priceCents: number }[];
  week: WeekDay[];
  /** Quem atende e os convites de profissional, com o que aparece ao lado. */
  people: { name: string; note: string; color: string | null }[];
}

const SHOWN = 4;

const Section = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1.5 border-t border-[#e1e4e8] px-4 py-3">
    <span className="text-[11px] font-semibold tracking-[.4px] text-[#475467] uppercase">
      {title}
    </span>
    {children}
  </div>
);

/**
 * O link público como a paciente vê no celular, com o que está na tela, salvo ou
 * não. Ele é sempre claro, também no tema escuro.
 */
export function LinkPreview({ data }: { data: PreviewData }) {
  const { background, text, onWhite } = brandColorInfo(data.brandColor);
  const { src, onError } = useImage(
    data.logoVersion && logoUrl(data.logoVersion),
  );
  const more = data.services.length - SHOWN;
  return (
    <div
      aria-hidden="true"
      className="w-full max-w-[300px] overflow-hidden rounded-[36px] border-10 border-[#1a1a2e] bg-white text-[#1a1a2e] shadow-[0_18px_40px_rgb(16_24_40/18%)] dark:border-[#4a4e57]"
    >
      <div className="flex flex-col items-center gap-1.5 bg-[#f5faff] px-4 pt-[18px] pb-3.5 text-center">
        {src ? (
          <img
            src={src}
            alt=""
            onError={onError}
            className="size-[52px] rounded-[14px] bg-white object-contain"
          />
        ) : (
          <span
            style={{ background, color: text }}
            className="flex size-[52px] items-center justify-center rounded-[14px] font-heading text-lg font-semibold"
          >
            {clinicInitials(data.name)}
          </span>
        )}
        <span className="max-w-full font-heading text-base leading-tight font-semibold wrap-anywhere">
          {data.name}
        </span>
        {data.type && (
          <span className="text-xs text-[#475467]">{data.type}</span>
        )}
        {data.address && (
          <span className="max-w-full text-[11px] wrap-anywhere text-[#616161]">
            {data.address}
          </span>
        )}
        {data.instagram && (
          <span
            style={{ color: onWhite }}
            className="max-w-full text-[11px] wrap-anywhere"
          >
            @{data.instagram}
          </span>
        )}
        <span
          style={{ background, color: text }}
          className="mt-1.5 flex h-9 w-full items-center justify-center rounded-lg text-[13px] font-medium"
        >
          Agendar horário
        </span>
      </div>
      {data.services.length > 0 && (
        <Section title="Serviços">
          {data.services
            .slice(0, SHOWN)
            .map(({ name, minutes, priceCents }, index) => (
              <div key={index} className="flex justify-between gap-2 text-xs">
                <span className="min-w-0 wrap-anywhere">
                  {name} · {minutes} min
                </span>
                <span className="flex-none font-medium">
                  {formatMoney(priceCents)}
                </span>
              </div>
            ))}
          {more > 0 && (
            <span style={{ color: onWhite }} className="text-[11px]">
              e mais {more} {more === 1 ? 'serviço' : 'serviços'}
            </span>
          )}
        </Section>
      )}
      <Section title="Horários">
        {weekGroups(data.week).map(({ label, hours }) => (
          <div key={label} className="flex justify-between gap-2 text-xs">
            <span className="flex-none">{label}</span>
            <span
              className={hours === 'Fechado' ? 'text-[#616161]' : 'text-right'}
            >
              {hours}
            </span>
          </div>
        ))}
      </Section>
      {data.people.length > 0 && (
        <Section title="Profissionais">
          {data.people.map(({ name, note, color }, index) => (
            <div key={index} className="flex items-center gap-2 text-xs">
              <span
                style={
                  color
                    ? { background: color, color: brandColorInfo(color).text }
                    : undefined
                }
                className="flex size-6 flex-none items-center justify-center rounded-full bg-[#e9edf3] text-[10px] font-bold text-[#344054]"
              >
                {initialsOf(name)}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
              <span className="max-w-[45%] text-right text-[10px] wrap-anywhere text-[#616161]">
                {note}
              </span>
            </div>
          ))}
        </Section>
      )}
    </div>
  );
}

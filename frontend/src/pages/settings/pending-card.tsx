import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { pendingItems } from '@/lib/clinic-settings/clinic-profile';
import type { PendingItem } from '@/lib/clinic-settings/clinic-profile';
import type { ClinicProfile } from '@/lib/clinic-settings/clinic-settings-api';
import { clinicInitials } from '@/lib/session/person';

const textsOf = (
  name: string,
): Record<PendingItem, { title: string; detail: string; action: string }> => ({
  logo: {
    title: 'Logo ainda não enviado.',
    detail: `O link público e os PDFs mostram só as iniciais "${clinicInitials(name)}".`,
    action: 'Enviar logo',
  },
  document: {
    title: 'CNPJ ou CPF em branco.',
    detail:
      'Ele aparece nos recibos, nos orçamentos e na política de privacidade do link.',
    action: 'Preencher documento',
  },
  phone: {
    title: 'Telefone em branco.',
    detail: 'O botão de WhatsApp do link não tem número para abrir.',
    action: 'Preencher telefone',
  },
  address: {
    title: 'Endereço incompleto.',
    detail: 'O botão "Como chegar" do link precisa da rua, da cidade e da UF.',
    action: 'Preencher endereço',
  },
});

/** O que falta preencher. Some quando não falta nada. */
export function PendingCard({
  profile,
  onGo,
}: {
  profile: ClinicProfile;
  onGo: (item: PendingItem) => void;
}) {
  const items = pendingItems(profile);
  if (items.length === 0) return null;
  const texts = textsOf(profile.name);
  return (
    <SectionCard
      icon="alert"
      iconTone="warning"
      title="Para revisar agora"
      subtitle="O que está incompleto em todas as áreas. Some daqui quando for resolvido."
      action={
        <StatusTag tone="warning">
          {items.length} {items.length === 1 ? 'item' : 'itens'}
        </StatusTag>
      }
    >
      <ul className="flex flex-col">
        {items.map((item) => (
          <li
            key={item}
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-overlay-divider py-2.5"
          >
            <Icon
              name="alert"
              strokeWidth={2}
              className="text-warning-strong-text"
            />
            <p className="min-w-0 flex-1 basis-48 text-sm leading-[1.45]">
              <strong className="font-semibold">{texts[item].title}</strong>{' '}
              <span className="text-subtle">{texts[item].detail}</span>
            </p>
            <Button
              variant="secondary"
              size="sm"
              className="max-md:h-11 max-md:w-full"
              onClick={() => onGo(item)}
            >
              {texts[item].action}
            </Button>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

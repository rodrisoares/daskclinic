import type { Control } from 'react-hook-form';
import { AffixField } from '@/components/form/affix-field';
import { Icon } from '@/components/icon';
import type { IconName } from '@/components/icon';
import { SOON_MESSAGE } from '@/components/soon-link';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { useNotify } from '@/hooks/use-notify';
import {
  PUBLIC_HOST,
  slugLimitText,
} from '@/lib/clinic-settings/clinic-profile';
import type { ProfileValues } from '@/lib/clinic-settings/clinic-profile';
import type { ClinicProfile } from '@/lib/clinic-settings/clinic-settings-api';
import { cn } from '@/lib/utils';
import type { SlugState } from './use-slug-check';

const SOON_ACTIONS: { icon: IconName; label: string }[] = [
  { icon: 'link', label: 'Abrir o link' },
  { icon: 'copy', label: 'Copiar o link' },
  { icon: 'globe', label: 'Regras e textos do link' },
];

const TONES: Partial<Record<SlugState, string>> = {
  invalid: 'font-medium text-error-text',
  taken: 'font-medium text-error-text',
  free: 'font-medium text-warning-strong-text',
};

function messageOf(state: SlugState, saved: string): string {
  switch (state) {
    case 'current':
      return 'Endereço atual, já divulgado nas mensagens, no Instagram e nos cartões.';
    case 'invalid':
      return 'Use de 3 a 40 letras minúsculas sem acento, números ou hífen (sem espaço).';
    case 'checking':
      return 'Conferindo se o nome está livre...';
    case 'taken':
      return 'Esse nome já é de outra clínica. Tente outro.';
    case 'free':
      return `Disponível. Ao salvar, ${PUBLIC_HOST}${saved} deixa de funcionar.`;
    case 'unknown':
      return 'Não deu para conferir agora. O nome é conferido de novo ao salvar.';
  }
}

/** O nome da clínica no endereço público. */
export function LinkCard<Output>({
  control,
  profile: { slug: saved, slugChange, timezone },
  state,
  readOnly,
}: {
  control: Control<ProfileValues, unknown, Output>;
  profile: ClinicProfile;
  state: SlugState;
  readOnly: boolean;
}) {
  const notify = useNotify();
  const isLocked = slugChange.left === 0;
  return (
    <SectionCard
      icon="link"
      title="Endereço do link público"
      subtitle="O nome no link é único na DaskClinic. Só letras minúsculas sem acento, números e hífen."
    >
      <fieldset
        disabled={readOnly || isLocked}
        className="min-w-0 md:max-w-[620px]"
      >
        <AffixField
          control={control}
          name="slug"
          label="Nome no link"
          prefix={PUBLIC_HOST}
          autoCapitalize="none"
          details={
            <span
              role="status"
              className={cn(
                'block text-[13px] leading-[1.4] wrap-anywhere text-subtle',
                TONES[state],
              )}
            >
              {messageOf(state, saved)}
              {isLocked && ` ${slugLimitText(slugChange.nextAt, timezone)}`}
            </span>
          }
        />
      </fieldset>
      {(state === 'free' || state === 'unknown') && (
        <Notice tone="warning">
          <strong className="font-semibold">Antes de salvar:</strong> o endereço
          antigo, {PUBLIC_HOST}
          {saved}, deixa de funcionar na hora. A bio do Instagram, o Google e os
          QR codes impressos param de abrir. Os links de agendamento e de
          orçamento já enviados às pacientes continuam valendo.
        </Notice>
      )}
      <div className="flex flex-wrap gap-2">
        {SOON_ACTIONS.map(({ icon, label }) => (
          <Button
            key={label}
            variant="secondary"
            size="sm"
            className="max-md:h-11 max-md:flex-auto"
            onClick={() => notify.info(SOON_MESSAGE)}
          >
            <Icon name={icon} size={16} strokeWidth={2} />
            {label}
          </Button>
        ))}
      </div>
    </SectionCard>
  );
}

import { DraftTextField } from '@/components/form/draft-text-field';
import { ColorDots } from '@/components/ui/color-dots';
import { Notice } from '@/components/ui/notice';
import type {
  OnboardingAttending,
  OnboardingSeats,
} from '@/lib/onboarding/onboarding-api';
import { attendingSeatsText } from '@/lib/onboarding/onboarding-drafts';
import { colorName } from '@/lib/services/service-texts';
import { SeatsShort } from './seats-short';
import { OptionCards, PlainNote } from './step-parts';
import type { SaveOnboarding } from './wizard';

const OPTIONS = [
  {
    value: 'yes',
    label: 'Sim, eu também atendo',
    detail:
      'Você ganha agenda, grade de horários e serviços, e ocupa 1 das vagas do plano.',
  },
  {
    value: 'no',
    label: 'Não, só administro',
    detail:
      'Você vê e gerencia tudo, mas não tem agenda própria nem ocupa vaga. Dá para mudar depois.',
  },
] as const;

export function AttendingStep({
  draft,
  seats,
  errors,
  save,
  refetch,
  onChange,
}: {
  draft: OnboardingAttending;
  seats: OnboardingSeats;
  errors: { displayName?: string; specialty?: string; seats?: string };
  save: SaveOnboarding;
  refetch: () => void;
  onChange: (changes: Partial<OnboardingAttending>) => void;
}) {
  const { alsoAttends, displayName, specialty, color } = draft;
  const { title, text } = attendingSeatsText(seats, alsoAttends);
  const needed = seats.others.length + 1;
  return (
    <>
      <OptionCards
        name="atende"
        label="Você também atende?"
        options={[...OPTIONS]}
        value={alsoAttends ? 'yes' : 'no'}
        onChange={(value) => onChange({ alsoAttends: value === 'yes' })}
        className="flex flex-col gap-2.5"
      />
      {alsoAttends && needed > seats.total ? (
        <SeatsShort
          seats={seats}
          needed={needed}
          reason="Todas as vagas estão em uso. Aumente as vagas para também atender."
          error={errors.seats}
          save={save}
          refetch={refetch}
        />
      ) : (
        <PlainNote icon="patients" live>
          <strong className="font-semibold">{title}</strong> {text}
        </PlainNote>
      )}
      {alsoAttends && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <DraftTextField
              label="Nome na agenda e no link público"
              hint="Como você aparece na agenda e no link."
              value={displayName}
              error={errors.displayName ?? ''}
              onChange={(value) => onChange({ displayName: value })}
            />
            <DraftTextField
              label="Sua especialidade"
              optional
              hint="Aparece no link público, ao lado do seu nome."
              value={specialty ?? ''}
              error={errors.specialty ?? ''}
              onChange={(value) => onChange({ specialty: value })}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium text-label">
              Cor na agenda
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <ColorDots
                label="Cor na agenda"
                value={color}
                onChange={(hex) => onChange({ color: hex })}
              />
              <span className="text-sm font-medium">{colorName(color)}</span>
            </div>
            <span className="text-xs leading-[1.45] text-muted-foreground">
              Os seus horários aparecem nesta cor na agenda da clínica.
            </span>
          </div>
          <Notice>
            A sua grade de horários começa igual ao horário da clínica. Depois,
            você ajusta em Configurações › Profissionais.
          </Notice>
        </>
      )}
    </>
  );
}

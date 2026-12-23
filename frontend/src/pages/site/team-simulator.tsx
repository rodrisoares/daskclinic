import { useState } from 'react';
import { Icon } from '@/components/icon';
import { MAX_SEATS } from '@/lib/plan/plan-prices';
import { maxProfessionals, teamSeats, withOwner } from '@/lib/plan/team-seats';
import type { Team } from '@/lib/plan/team-seats';
import { cn } from '@/lib/utils';
import { CountStepper } from './count-stepper';
import { PricePanel } from './price-panel';
import { SimulatorStep } from './simulator-step';
import { TeamSeats } from './team-seats';

/** A equipe da clínica, as vagas dela e o preço, que mudam juntos. */
export function TeamSimulator() {
  const [team, setTeam] = useState<Team>({
    ownerSees: true,
    professionals: 2,
    receptionists: 2,
  });

  return (
    <div className="flex flex-col rounded-3xl border border-site-line bg-surface shadow-[0_24px_48px_-28px_rgb(13_43_82/25%)] xl:flex-row">
      <div className="flex min-w-0 flex-1 flex-col gap-5 px-[18px] py-[22px] md:gap-[26px] md:px-9 md:py-8">
        <SimulatorStep number={1}>Sua equipe</SimulatorStep>
        <div className="grid gap-5 md:grid-cols-[1.15fr_1fr_1fr] md:gap-6">
          <div className="flex flex-col gap-2">
            <span id="sim-dono" className="text-[15px] font-semibold">
              Dono(a) atende pacientes?
            </span>
            <div role="group" aria-labelledby="sim-dono" className="flex gap-2">
              {[true, false].map((sees) => (
                <button
                  key={String(sees)}
                  type="button"
                  aria-pressed={team.ownerSees === sees}
                  onClick={() => setTeam((before) => withOwner(before, sees))}
                  className={cn(
                    'h-[46px] min-w-20 rounded-[11px] border px-[18px] text-[16px] font-medium',
                    team.ownerSees === sees
                      ? 'border-brand bg-brand text-white'
                      : 'border-site-line bg-surface text-label hover:border-site-hover-line hover:bg-site-hover',
                  )}
                >
                  {sees ? 'Sim' : 'Não'}
                </button>
              ))}
            </div>
            <span className="text-[13px] leading-[1.45] text-subtle">
              {team.ownerSees
                ? 'Ocupa 1 vaga, como cada profissional.'
                : 'Não ocupa vaga: só cuida da clínica.'}
            </span>
          </div>
          <CountStepper
            id="sim-prof"
            label="Profissionais"
            hint="Cada profissional ocupa 1 vaga."
            value={team.professionals}
            max={maxProfessionals(team.ownerSees)}
            less="Diminuir profissionais"
            more="Aumentar profissionais"
            onChange={(professionals) =>
              setTeam((before) => ({ ...before, professionals }))
            }
          />
          <CountStepper
            id="sim-rec"
            label="Recepcionistas"
            hint="Não ocupam vaga: o preço não muda."
            value={team.receptionists}
            max={MAX_SEATS}
            less="Diminuir recepcionistas"
            more="Aumentar recepcionistas"
            onChange={(receptionists) =>
              setTeam((before) => ({ ...before, receptionists }))
            }
          />
        </div>
        <div className="h-px bg-surface-border" />
        <SimulatorStep number={2}>As vagas</SimulatorStep>
        <div className="flex flex-col gap-3.5">
          <TeamSeats team={team} />
          <p className="flex items-start gap-2.5 text-[15px] leading-normal text-label">
            <Icon
              name="plus"
              strokeWidth={2}
              className="mt-0.5 text-site-link"
            />
            Chegou alguém? Você aumenta as vagas quando quiser, em Meu plano.
          </p>
        </div>
      </div>
      <PricePanel seats={teamSeats(team)} />
    </div>
  );
}

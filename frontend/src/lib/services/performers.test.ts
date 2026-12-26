// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  outdatedVersion,
  ownVersion,
  performer,
  performerAna,
} from '@/test/professionals';
import { filler } from '@/test/services';
import {
  newPerformers,
  ownTermsTexts,
  performersDraft,
  performersOf,
} from './performers';
import type { PerformersDraft } from './performers';
import {
  changesText,
  clinicChanges,
  compareLines,
  differenceText,
  missingSteps,
  missingText,
  stepNote,
  versionText,
} from './protocol-diff';

const NBSP = '\u00a0';
const run = (
  draft: PerformersDraft,
  saved = [performerAna(), performer({ priceCents: 120000 })],
  wait = 0,
) => performersDraft(saved, draft, wait);

describe('quem realiza', () => {
  it('sem mexer, nada muda', () => {
    const same = { performs: true, priceCents: 120000, durationMinutes: '' };
    expect(run({ 'pro-carla': same })).toMatchObject({
      rows: [],
      changes: [],
      blocked: '',
    });
  });

  it('manda só o preço ou a duração mudados', () => {
    const { changes, rows, pricesChanged } = run({
      'pro-carla': { performs: true, priceCents: null, durationMinutes: '75' },
    });
    expect(changes).toEqual([
      {
        id: 'pro-carla',
        performs: true,
        priceCents: null,
        durationMinutes: 75,
      },
    ]);
    expect(pricesChanged).toBe(true);
    expect(rows).toEqual([
      {
        label: 'Preço com Dra. Carla',
        from: `R$${NBSP}1.200,00`,
        to: 'O padrão',
      },
      { label: 'Duração com Dra. Carla', from: 'A padrão', to: '75 min' },
    ]);
  });

  it('ao desmarcar, não manda o preço: ele fica guardado', () => {
    const { changes, rows, performing } = run({
      'pro-carla': { performs: false, priceCents: 1, durationMinutes: '999' },
    });
    expect(changes).toEqual([{ id: 'pro-carla', performs: false }]);
    expect(rows).toEqual([
      { label: 'Dra. Carla Souza', from: 'Realiza', to: 'Não realiza' },
    ]);
    expect(performing).toHaveLength(1);
  });

  it('ao marcar de novo, mostra o que volta e não o manda', () => {
    const away = performer({ performs: false, priceCents: 120000 });
    const { changes, rows } = run(
      {
        'pro-carla': {
          performs: true,
          priceCents: 120000,
          durationMinutes: '',
        },
      },
      [away],
    );
    expect(changes).toEqual([{ id: 'pro-carla', performs: true }]);
    expect(rows).toEqual([
      {
        label: 'Dra. Carla Souza',
        from: 'Não realiza',
        to: `Realiza, R$${NBSP}1.200,00`,
      },
    ]);
  });

  it('confere os limites e a espera do serviço', () => {
    const own = (durationMinutes: string, priceCents = 0) =>
      run(
        { 'pro-carla': { performs: true, priceCents, durationMinutes } },
        undefined,
        45,
      ).people[1].errors;
    expect(own('45')).toEqual({ price: '', duration: '' });
    expect(own('44').duration).toBe(
      'A espera precisa caber na duração do atendimento.',
    );
    expect(own('4').duration).toBe('Use de 5 a 720 minutos.');
    expect(own('', 99_999_99 + 1).price).toMatch(/^O valor vai até/);
    expect(
      run({
        'pro-carla': { performs: true, priceCents: 0, durationMinutes: '4' },
      }).blocked,
    ).toBe('Corrija a duração de Dra. Carla Souza para salvar.');
  });

  it('num serviço novo, ninguém começa marcado', () => {
    const { id, displayName, name, color, photo } = performer({
      priceCents: 1,
    });
    expect(
      newPerformers([{ id, displayName, name, color, photo }])[0],
    ).toMatchObject({ performs: false, priceCents: null });
  });

  it('nas listas, mostra quem faz e o que é próprio', () => {
    const item = filler({
      performers: [
        { professionalId: 'pro-ana', priceCents: null, durationMinutes: null },
        { professionalId: 'pro-carla', priceCents: 0, durationMinutes: 75 },
      ],
    });
    const people = [performerAna(), performer()];
    expect(performersOf(item, people)).toHaveLength(2);
    expect(performersOf(item, [])).toEqual([]);
    expect(ownTermsTexts(item, people)).toEqual({
      price: ['Dra. Carla: Sem valor'],
      duration: ['Dra. Carla: 75 min'],
    });
  });
});

describe('versões do protocolo', () => {
  const clinic = filler().protocol!;

  it('acha o que a clínica mudou desde a versão', () => {
    const changes = clinicChanges(clinic, outdatedVersion());
    expect(changes).toMatchObject({ changed: [2], added: [3], removed: [] });
    expect(changesText(changes)).toBe('mudou o passo 2 e criou o passo 3');
    expect(missingText(changes, [])).toBe(
      'Não tem o passo 3 da clínica, que é novo.',
    );
    expect(missingText(changes, outdatedVersion().steps)).toBe('');
    expect(clinicChanges(clinic, ownVersion())).toMatchObject({
      changed: [],
      added: [],
    });
  });

  it('diz quando a clínica só tirou ou trocou a ordem', () => {
    const seen = [...clinic.steps, { id: 'p9', text: 'Antigo.' }];
    expect(
      changesText(clinicChanges(clinic, outdatedVersion({ seenSteps: seen }))),
    ).toBe('tirou 1 passo');
    expect(
      changesText(
        clinicChanges(
          clinic,
          outdatedVersion({ seenSteps: [...clinic.steps].reverse() }),
        ),
      ),
    ).toBe('mudou a ordem dos passos');
  });

  it('põe as duas lado a lado', () => {
    const lines = compareLines(clinic, outdatedVersion());
    expect(lines.map(({ note }) => note)).toEqual(['', 'Diferente', '']);
    expect(lines[1]).toMatchObject({ clinicMark: 'changed', isOldText: true });
    const short = compareLines(
      clinic,
      ownVersion({ steps: [clinic.steps[0]] }),
    );
    expect(short.map(({ note }) => note)).toEqual([
      '',
      'Falta nesta versão',
      'Falta nesta versão',
    ]);
    const long = compareLines({ steps: [] }, ownVersion());
    expect(long[0].note).toBe('Só nesta versão');
    expect([0, 1, 2].map(differenceText)).toEqual([
      'Igual ao protocolo da clínica.',
      '1 passo diferente do protocolo da clínica.',
      '2 passos diferentes do protocolo da clínica.',
    ]);
  });

  it('marca os passos em edição', () => {
    const { steps } = ownVersion();
    expect(stepNote(steps, 0, clinic.steps)).toBeNull();
    expect(stepNote(steps, 1, clinic.steps)).toEqual({
      label: 'Diferente da clínica',
      clinic: 'Fotografar os lábios.',
    });
    expect(
      stepNote([...steps, { text: 'Extra.' }], 3, clinic.steps)?.label,
    ).toBe('Só nesta versão');
    expect(missingSteps(steps, clinic.steps)).toEqual([]);
    expect(
      missingSteps([steps[0]], clinic.steps).map(({ number }) => number),
    ).toEqual([2, 3]);
    expect(
      versionText(ownVersion({ updatedByMe: true }), () => '25/11/2026'),
    ).toBe('3 passos · versão de 25/11/2026, editada por você');
  });
});

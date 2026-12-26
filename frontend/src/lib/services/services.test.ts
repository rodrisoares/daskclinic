// @vitest-environment node
import { performersDraft } from './performers';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, filler, service } from '@/test/services';
import {
  isSameProtocol,
  moveStep,
  newStep,
  protocolProblem,
  toSteps,
} from './protocol';
import {
  agendaTime,
  missingText,
  newServiceDraft,
  newValues,
  serviceDraft,
  serviceSchema,
  toFields,
  toValues,
} from './service-draft';
import type { ServiceValues } from './service-draft';
import {
  colorName,
  extrasOf,
  kindText,
  linkText,
  matchesSearch,
  priceText,
  situationText,
  usageText,
} from './service-texts';

const SAO_PAULO = 'America/Sao_Paulo';

describe('textos do serviço', () => {
  it('diz o tipo, com o tipo de consulta', () => {
    expect(kindText(service())).toBe('Procedimento');
    expect(kindText({ kind: 'CONSULTATION', consultationKind: 'RETURN' })).toBe(
      'Consulta · retorno',
    );
  });

  it('diz "Sem valor" no preço zero', () => {
    expect(priceText(0)).toBe('Sem valor');
    expect(priceText(18000)).toBe('R$\u00a0180,00');
  });

  it('diz desde quando está inativo, no fuso da clínica', () => {
    expect(situationText(service(), SAO_PAULO)).toBe('Ativo');
    expect(
      situationText(
        { isActive: false, deactivatedAt: '2026-09-16T01:00:00.000Z' },
        SAO_PAULO,
      ),
    ).toBe('Inativo desde 15/09/2026');
    expect(
      situationText({ isActive: false, deactivatedAt: null }, SAO_PAULO),
    ).toBe('Inativo');
  });

  it.each([
    [{}, ['Preparo de 15 min']],
    [
      { prepMinutes: 0, waitStartMinutes: 25, waitDurationMinutes: 20 },
      ['Espera do minuto 25 ao 45'],
    ],
    [{ prepMinutes: 0, returnAfterDays: 1 }, ['Retorno em 1 dia']],
    [{ prepMinutes: 0, returnAfterDays: 15 }, ['Retorno em 15 dias']],
    [{ prepMinutes: 0, returnAfterDays: 30 }, ['Retorno em 30 dias']],
    [{ prepMinutes: 0, returnAfterDays: 60 }, ['Retorno a cada 2 meses']],
    [{ prepMinutes: 0, suggestedSessions: 1 }, ['1 sessão sugerida']],
    [{ prepMinutes: 0, suggestedSessions: 6 }, ['6 sessões sugeridas']],
    [
      {
        prepMinutes: 0,
        priceCents: 0,
        kind: 'CONSULTATION',
        consultationKind: 'EVALUATION',
      },
      ['Gratuita, não entra no faturamento'],
    ],
    [
      { prepMinutes: 0, kind: 'CONSULTATION', consultationKind: 'RETURN' },
      ['Ligado ao procedimento de origem'],
    ],
  ] as const)('resume os extras de %j', (changes, extras) => {
    expect(extrasOf(service(changes))).toEqual(extras);
  });

  it('diz como aparece no link', () => {
    expect(linkText({ showOnline: false, showPriceOnline: true })).toBe(
      'Não aparece',
    );
    expect(linkText({ showOnline: true, showPriceOnline: true })).toBe(
      'Com preço',
    );
    expect(linkText({ showOnline: true, showPriceOnline: false })).toBe(
      'Sem preço',
    );
  });

  it.each([
    [
      0,
      0,
      'Nenhum agendamento futuro e nenhum pacote vendido usa este serviço.',
    ],
    [
      1,
      0,
      '1 agendamento futuro e nenhum pacote vendido usa este serviço. Ele continua valendo.',
    ],
    [
      2,
      1,
      '2 agendamentos futuros e 1 pacote vendido usam este serviço. Eles continuam valendo.',
    ],
  ])(
    'conta o que usa o serviço: %i e %i',
    (futureAppointments, soldPackages, text) => {
      expect(usageText({ futureAppointments, soldPackages })).toBe(text);
    },
  );

  it('busca sem ligar para acentos, maiúsculas e espaços', () => {
    expect(matchesSearch('Avaliação facial', '  AVALIACAO ')).toBe(true);
    expect(matchesSearch('Avaliação facial', 'corporal')).toBe(false);
  });

  it('dá nome à cor, ou mostra o código', () => {
    expect(colorName('#1976D2')).toBe('Azul');
    expect(colorName('#000000')).toBe('#000000');
  });
});

describe('protocolo', () => {
  const steps = ['a', 'b', 'c'].map((text) => newStep({ id: text, text }));

  it('troca de lugar com o vizinho e para nas pontas', () => {
    const order = (list: typeof steps) => list.map(({ text }) => text).join('');
    expect(order(moveStep(steps, 1, -1))).toBe('bac');
    expect(order(moveStep(steps, 1, 1))).toBe('acb');
    expect(moveStep(steps, 0, -1)).toBe(steps);
    expect(moveStep(steps, 2, 1)).toBe(steps);
  });

  it('manda o texto limpo, e o id só do passo que já existe', () => {
    expect(
      toSteps([newStep({ id: 'x', text: ' a ' }), newStep({ text: 'b' })]),
    ).toEqual([{ id: 'x', text: 'a' }, { text: 'b' }]);
  });

  it('aponta o passo vazio ou comprido demais', () => {
    expect(protocolProblem([{ text: 'a' }, { text: '  ' }])).toBe(
      'Preencha ou remova o passo 2 para salvar.',
    );
    expect(protocolProblem([{ text: 'a'.repeat(1001) }])).toContain('passo 1');
    expect(protocolProblem([{ text: 'a'.repeat(1000) }])).toBe('');
  });

  it('percebe texto, ordem e quantidade diferentes', () => {
    const saved = toSteps(steps);
    expect(isSameProtocol(saved, toSteps(steps))).toBe(true);
    expect(isSameProtocol(saved, toSteps(moveStep(steps, 0, 1)))).toBe(false);
    expect(isSameProtocol(saved, saved.slice(1))).toBe(false);
    expect(
      isSameProtocol(saved, [{ id: 'a', text: 'outro' }, ...saved.slice(1)]),
    ).toBe(false);
  });
});

const values = (changes: Partial<ServiceValues> = {}): ServiceValues => ({
  ...toValues(service()),
  ...changes,
});
const problems = (changes: Partial<ServiceValues>) => {
  const result = serviceSchema.safeParse(values(changes));
  return Object.fromEntries(
    result.success
      ? []
      : result.error.issues.map(({ path, message }) => [path[0], message]),
  );
};

describe('conferência dos campos', () => {
  it.each([
    [{ durationMinutes: '5' }, {}],
    [{ durationMinutes: '720' }, {}],
    [{ durationMinutes: '4' }, { durationMinutes: 'Use de 5 a 720 minutos.' }],
    [
      { durationMinutes: '721' },
      { durationMinutes: 'Use de 5 a 720 minutos.' },
    ],
    [{ durationMinutes: '' }, { durationMinutes: 'Informe a duração.' }],
    [{ prepMinutes: '' }, {}],
    [{ prepMinutes: '240' }, {}],
    [{ prepMinutes: '241' }, { prepMinutes: 'Use de 0 a 240 minutos.' }],
    [{ returnAfterDays: '730' }, {}],
    [{ returnAfterDays: '0' }, { returnAfterDays: 'Use de 1 a 730 dias.' }],
    [{ returnAfterDays: '731' }, { returnAfterDays: 'Use de 1 a 730 dias.' }],
    [
      { suggestedSessions: '101' },
      { suggestedSessions: 'Use de 1 a 100 sessões.' },
    ],
    [{ priceCents: 9_999_999 }, {}],
    [
      { priceCents: 10_000_000 },
      { priceCents: 'O valor vai até R$\u00a099.999,99.' },
    ],
    [{ priceCents: null }, { priceCents: 'Informe o preço padrão.' }],
    [
      { priceCents: null, kind: 'CONSULTATION', consultationKind: 'RETURN' },
      {},
    ],
    [{ name: '  ' }, { name: 'Escreva o nome do serviço.' }],
    [{ name: 'a'.repeat(121) }, { name: 'Use até 120 caracteres.' }],
    [
      { preInstructions: 'a'.repeat(2001) },
      { preInstructions: 'Use até 2000 caracteres.' },
    ],
    [{ waitStartMinutes: '40', waitDurationMinutes: '20' }, {}],
    [
      { waitStartMinutes: '41', waitDurationMinutes: '20' },
      {
        waitDurationMinutes:
          'A espera precisa caber nos 60 min do atendimento.',
      },
    ],
    [
      { waitStartMinutes: '10' },
      { waitDurationMinutes: 'Informe quanto a espera dura.' },
    ],
    [
      { waitDurationMinutes: '10' },
      { waitStartMinutes: 'Informe em que minuto a espera começa.' },
    ],
  ] as [Partial<ServiceValues>, Record<string, string>][])(
    'com %j',
    (changes, expected) => {
      expect(problems(changes)).toEqual(expected);
    },
  );

  it('diz na barra o básico que falta', () => {
    expect(missingText(newValues('x'))).toBe(
      'Dê um nome ao serviço para salvar.',
    );
    expect(missingText(values({ durationMinutes: '0' }))).toBe(
      'Informe a duração para salvar.',
    );
    expect(missingText(values({ priceCents: null }))).toBe(
      'Informe o preço padrão para salvar.',
    );
    expect(missingText(values())).toBe('');
  });
});

describe('o que muda', () => {
  const draft = (changes: Partial<ServiceValues>, saved = service()) =>
    serviceDraft(
      saved,
      { ...toValues(saved), ...changes },
      CATEGORIES,
      performersDraft([], {}, 0),
    );

  it('sem mexer, não muda nada', () => {
    expect(draft({})).toEqual({ changes: {}, rows: [], effects: [] });
    expect(draft({}, filler()).rows).toEqual([]);
  });

  it('manda só o que mudou, com o antes e o depois', () => {
    const { changes, rows, effects } = draft({
      priceCents: 20000,
      categoryId: 'cat-corporal',
      color: '#1976D2',
      returnAfterDays: '1',
      waitStartMinutes: '10',
      waitDurationMinutes: '5',
    });
    expect(changes).toEqual({
      priceCents: 20000,
      categoryId: 'cat-corporal',
      color: '#1976D2',
      returnAfterDays: 1,
      waitStartMinutes: 10,
      waitDurationMinutes: 5,
    });
    expect(rows).toContainEqual({
      label: 'Preço padrão',
      from: 'R$\u00a0180,00',
      to: 'R$\u00a0200,00',
    });
    expect(rows).toContainEqual({
      label: 'Categoria',
      from: 'Facial',
      to: 'Corporal',
    });
    expect(rows).toContainEqual({
      label: 'Cor na agenda',
      from: 'Rosa',
      to: 'Azul',
    });
    expect(rows).toContainEqual({
      label: 'Prazo de retorno',
      from: '(vazio)',
      to: '1 dia',
    });
    expect(rows).toContainEqual({
      label: 'Início da espera',
      from: '(vazio)',
      to: '10 min',
    });
    expect(effects).toEqual([expect.stringMatching(/^O preço novo vale/)]);
  });

  it('avisa que a duração nova vale só para os próximos', () => {
    expect(draft({ prepMinutes: '' }).effects).toEqual([
      expect.stringMatching(/mantêm a duração antiga/),
    ]);
    expect(draft({ prepMinutes: '' }).changes).toEqual({ prepMinutes: 0 });
  });

  it('avisa o que acontece com o link', () => {
    expect(draft({ showOnline: false }).effects).toEqual([
      'O serviço sai do link público. Quem já marcou continua marcado.',
    ]);
    expect(draft({ showOnline: true }, filler()).effects).toEqual([
      'O serviço passa a aparecer no link público.',
    ]);
  });

  it('ao inativar, conta uma vez só que ele sai do link', () => {
    const off = { isActive: false, showOnline: false };
    expect(draft(off).effects).toEqual([
      'O serviço sai dos novos agendamentos, do link e dos orçamentos novos.',
    ]);
    const used = service({
      usage: { futureAppointments: 2, soldPackages: 0 },
    });
    expect(draft(off, used).effects[0]).toContain('Eles continuam valendo.');
    expect(
      draft({ isActive: true }, service({ isActive: false, showOnline: false }))
        .effects,
    ).toEqual(['O serviço volta aos novos agendamentos e orçamentos.']);
  });

  it('avisa que o protocolo fica guardado na consulta e volta no procedimento', () => {
    const toConsultation = draft({ kind: 'CONSULTATION' }, filler());
    expect(toConsultation.changes).toEqual({
      kind: 'CONSULTATION',
      consultationKind: 'EVALUATION',
    });
    expect(toConsultation.effects[0]).toMatch(/ficam guardados/);
    const back = draft(
      { kind: 'PROCEDURE' },
      filler({ kind: 'CONSULTATION', consultationKind: 'OTHER' }),
    );
    expect(back.rows).toEqual([
      { label: 'Tipo', from: 'Consulta', to: 'Procedimento' },
    ]);
    expect(back.changes).toEqual({ kind: 'PROCEDURE', consultationKind: null });
    expect(back.effects).toEqual([
      'O protocolo guardado volta a aparecer, com 3 passos.',
    ]);
  });

  it('limpa o nome e as orientações', () => {
    const { changes } = draft({
      name: '  Limpeza   profunda ',
      preInstructions: '  ',
    });
    expect(changes).toEqual({ name: 'Limpeza profunda' });
  });
});

describe('serviço novo', () => {
  it('mostra o que foi preenchido, com o preço zero e os passos', () => {
    const typed = { ...newValues('cat-facial'), name: 'Novo', priceCents: 0 };
    const { rows, effects } = newServiceDraft(
      typed,
      2,
      CATEGORIES,
      performersDraft([], {}, 0),
    );
    expect(rows).toEqual([
      { label: 'Nome', from: '(vazio)', to: 'Novo' },
      { label: 'Preço padrão', from: '(vazio)', to: 'R$\u00a00,00' },
      { label: 'Protocolo', from: '(vazio)', to: '2 passos' },
    ]);
    expect(effects).toEqual(['O serviço entra no catálogo.']);
  });

  it('na consulta, não conta os passos', () => {
    const typed: ServiceValues = {
      ...newValues('cat-facial'),
      kind: 'CONSULTATION',
      showOnline: true,
      isActive: false,
    };
    const { rows, effects } = newServiceDraft(
      typed,
      2,
      CATEGORIES,
      performersDraft([], {}, 0),
    );
    expect(rows.map(({ label }) => label)).not.toContain('Protocolo');
    expect(effects).toEqual([
      'O serviço passa a aparecer no link público.',
      'O serviço entra no catálogo como inativo.',
    ]);
  });

  it('no retorno, o preço em branco vale zero', () => {
    const typed: ServiceValues = {
      ...newValues('cat-outros'),
      kind: 'CONSULTATION',
      consultationKind: 'RETURN',
    };
    expect(toFields(typed).priceCents).toBe(0);
  });
});

describe('tempo na agenda', () => {
  const time = (changes: Partial<ServiceValues>) =>
    agendaTime(values({ prepMinutes: '0', ...changes }));

  it('só com o atendimento', () => {
    expect(time({}).text).toBe('A agenda reserva 60 min.');
    expect(time({}).parts).toHaveLength(1);
  });

  it('com preparo e espera', () => {
    const { parts, text } = time({
      prepMinutes: '15',
      waitStartMinutes: '25',
      waitDurationMinutes: '20',
    });
    expect(parts.map(({ minutes }) => minutes)).toEqual([25, 20, 15, 15]);
    expect(text).toBe(
      'A agenda reserva 75 min (60 de atendimento e 15 de preparo). Do minuto 25 ao 45, a profissional fica livre para outro atendimento.',
    );
  });

  it('a espera que não cabe não entra na barra', () => {
    const { parts } = time({
      waitStartMinutes: '50',
      waitDurationMinutes: '20',
    });
    expect(parts).toHaveLength(1);
  });

  it('a espera até o fim não deixa um pedaço vazio', () => {
    const { parts } = time({
      waitStartMinutes: '40',
      waitDurationMinutes: '20',
    });
    expect(parts).toHaveLength(2);
  });
});

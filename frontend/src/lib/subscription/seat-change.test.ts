// @vitest-environment node
import { expect, it } from 'vitest';
import { lockedView, subscriptionView, trialView } from '@/test/subscription';
import { checkSeats, seatsChangedText, seatsSummary } from './seat-change';

const active = subscriptionView();
const locked = lockedView();
const [me, carla, marina] = active.seatHolders;

it.each([
  ['', active, 'Digite a quantidade de vagas, só com números.'],
  ['0', active, 'O mínimo é 1 vaga.'],
  ['1000', active, 'O máximo é 999 vagas.'],
  [
    '2',
    active,
    '3 vagas estão em uso. Para ficar com 2, cancele o convite de Marina Castro ou desative alguém com agenda em Usuários.',
  ],
  [
    '1',
    { ...active, seatHolders: [me, carla, { ...carla, id: 'bia' }] },
    '3 vagas estão em uso. Para ficar com 1, libere 2: desative alguém com agenda em Usuários.',
  ],
  [
    '1',
    { ...active, seatHolders: [me, marina, { ...marina, id: 'rui' }] },
    '3 vagas estão em uso. Para ficar com 1, libere 2: cancele um convite pendente ou desative alguém com agenda em Usuários.',
  ],
  [
    '5',
    locked,
    'Em somente leitura, só dá para diminuir. Para aumentar, primeiro é preciso pagar.',
  ],
  ['3', active, ''],
  ['999', active, ''],
])('%s vagas', (text, view, problem) => {
  expect(checkSeats(text, view).problem).toBe(problem);
});

it('em somente leitura, conta quantos precisam sair', () => {
  expect(checkSeats('1', locked)).toMatchObject({
    problem: '',
    mustRelease: 2,
  });
  expect(checkSeats('3', locked).mustRelease).toBe(0);
});

it('resume quem ocupa', () => {
  expect(seatsSummary(active)).toBe('1 convite pendente · 1 vaga livre');
  expect(seatsSummary({ ...trialView(3), seats: 3, seatHolders: [me] })).toBe(
    '2 vagas livres · no teste, muda sem custo',
  );
  expect(
    seatsSummary({ ...active, seats: 2, seatHolders: [marina, marina] }),
  ).toBe('2 convites pendentes · nenhuma vaga livre');
});

it('conta o que mudou', () => {
  expect([
    seatsChangedText(active, 5, []),
    seatsChangedText(active, 3, []),
    seatsChangedText(trialView(3), 1, []),
    seatsChangedText(locked, 1, [me, marina]),
    seatsChangedText(locked, 2, [carla]),
  ]).toEqual([
    'Pronto: agora são 5 vagas.',
    'Pronto: agora são 3 vagas. O valor muda a partir do ciclo seguinte.',
    'Pronto: agora é 1 vaga, sem custo no teste.',
    'Pronto: agora é 1 vaga, e você deixou de atender e o convite de Marina Castro foi cancelado.',
    'Pronto: agora são 2 vagas, e Carla Souza perdeu a agenda.',
  ]);
});

// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { teamInvite, teamMember, teamView, teamViewOfPaulo } from '@/test/team';
import {
  deactivatedText,
  inviteText,
  lacksSeat,
  lastAccessText,
  peopleOf,
  seatPreview,
} from './people';
import { actionsOf, lockOf } from './person-actions';

const ZONE = 'America/Sao_Paulo';
const NOW = Date.parse('2026-12-08T15:00:00.000Z');
const plain = (text: string) => text.replace(/\u00a0/g, ' ');

describe('peopleOf', () => {
  it('ordena por papel, com os desativados no fim', () => {
    expect(peopleOf(teamView()).map(({ name }) => name)).toEqual([
      'Ana Lima',
      'Paulo Andrade',
      'Carla Souza',
      'Marina Castro',
      'Lucas Pereira',
      'Tatiane Moura',
      'Marina Torres',
    ]);
  });
});

describe('os textos', () => {
  const person = { id: 'x', name: 'X', role: 'RECEPTION' } as const;
  const access = (at: string) =>
    lastAccessText(
      teamMember({
        ...person,
        lastAccess: { at, browser: 'Chrome', os: 'Windows' },
      }),
      NOW,
      ZONE,
    );

  it.each([
    ['2026-12-08T12:08:00.000Z', 'Hoje, 09:08 · Chrome no Windows'],
    ['2026-12-07T22:10:00.000Z', 'Ontem, 19:10 · Chrome no Windows'],
    ['2026-12-05T21:40:00.000Z', '05/12, 18:40 · Chrome no Windows'],
    ['2025-12-05T21:40:00.000Z', '05/12/2025, 18:40 · Chrome no Windows'],
    // De madrugada em UTC, ainda é o dia anterior na clínica.
    ['2026-12-08T02:00:00.000Z', 'Ontem, 23:00 · Chrome no Windows'],
  ])('o último acesso em %s', (at, text) => {
    expect(access(at)).toBe(text);
  });

  it('quem ainda não entrou mostra até quando a senha vale', () => {
    const waiting = (expiresAt: string | null) =>
      lastAccessText(
        teamMember({
          ...person,
          lastAccess: null,
          tempPassword: { expiresAt },
        }),
        NOW,
        ZONE,
      );
    expect(waiting('2026-12-09T12:20:00.000Z')).toBe(
      'Ainda não entrou · senha vale até 09/12, 09:20',
    );
    expect(waiting('2026-12-07T12:20:00.000Z')).toBe(
      'Ainda não entrou · a senha venceu em 07/12, 09:20',
    );
    expect(waiting(null)).toBe('Ainda não entrou');
    expect(
      lastAccessText(teamMember({ ...person, lastAccess: null }), NOW, ZONE),
    ).toBe('Ainda não entrou');
  });

  it('o convite e a desativação', () => {
    const dates = {
      sentAt: '2026-11-24T15:00:00.000Z',
      expiresAt: '2026-12-01T15:00:00.000Z',
    };
    expect(inviteText(teamInvite({ ...person, ...dates }), ZONE)).toBe(
      'Enviado em 24/11/2026 · vale até 01/12/2026',
    );
    expect(
      inviteText(teamInvite({ ...person, ...dates, isExpired: true }), ZONE),
    ).toBe('Enviado em 24/11/2026 · venceu em 01/12/2026');
    const at = '2026-12-01T15:00:00.000Z';
    expect(
      deactivatedText(
        teamMember({ ...person, deactivated: { at, byName: 'Ana Lima' } }),
        ZONE,
      ),
    ).toBe('Desativada em 01/12/2026 por Ana Lima');
    expect(
      deactivatedText(
        teamMember({ ...person, deactivated: { at, byName: null } }),
        ZONE,
      ),
    ).toBe('Desativada em 01/12/2026');
  });

  it('a prévia da vaga muda no teste', () => {
    const { seats } = teamView();
    expect(plain(seatPreview(seats))).toBe(
      'O plano passa de R$ 259,00 para R$ 308,00 por mês. Uma vaga criada no meio do ciclo é cobrada pelo mês inteiro.',
    );
    expect(plain(seatPreview({ ...seats, isTrial: true }))).toBe(
      'Durante o teste, você não paga nada. Depois dele, o plano passa de R$ 259,00 para R$ 308,00 por mês.',
    );
  });

  it('só falta vaga a quem precisa de uma', () => {
    const { seats } = teamView();
    expect(lacksSeat(true, seats)).toBe(false);
    expect(lacksSeat(true, { ...seats, used: 5 })).toBe(true);
    // Depois de diminuir o plano, pode haver mais gente que vagas.
    expect(lacksSeat(true, { ...seats, used: 7 })).toBe(true);
    expect(lacksSeat(false, { ...seats, used: 5 })).toBe(false);
  });
});

describe('as ações', () => {
  const holder = { isHolder: true, holderName: 'Ana Lima' };
  const other = { isHolder: false, holderName: 'Ana Lima' };
  const of = (name: string, viewer = holder) => {
    const team = viewer.isHolder ? teamView() : teamViewOfPaulo();
    const person = peopleOf(team).find((item) => item.name === name)!;
    return {
      labels: actionsOf(person, viewer)
        .filter(({ disabled }) => !disabled)
        .map(({ label }) => label),
      lock: lockOf(person, viewer),
    };
  };

  it('de quem é titular', () => {
    expect(of('Ana Lima').labels).toEqual(['Editar meus dados']);
    expect(of('Paulo Andrade').labels).toEqual([
      'Editar dados',
      'Mudar papel',
      'Desativar',
    ]);
    expect(of('Carla Souza').labels).toEqual([
      'Editar dados',
      'Mudar papel',
      'Desativar',
      'Desligar o 2FA',
    ]);
    expect(of('Lucas Pereira').labels).toContain('Definir outra senha');
    expect(of('Marina Castro').labels).toEqual([
      'Editar dados',
      'Reenviar convite',
      'Cancelar convite',
    ]);
    expect(of('Tatiane Moura').labels).toEqual([
      'Editar dados',
      'Enviar convite novo',
      'Descartar',
    ]);
    expect(of('Marina Torres').labels).toEqual(['Editar dados', 'Reativar']);
  });

  it('de outro dono, que não mexe em donos', () => {
    expect(of('Ana Lima', other).labels).toEqual([]);
    expect(of('Ana Lima', other).lock?.short).toBe('Titular: transfira antes');
    expect(of('Paulo Andrade', other).labels).toEqual(['Editar meus dados']);
    expect(of('Paulo Andrade', other).lock?.full).toBe(
      'Só quem é titular, Ana Lima, promove, rebaixa ou desativa donos.',
    );
    expect(of('Carla Souza', other).labels).toContain('Desligar o 2FA');
  });

  it('o 2FA que só o suporte desliga', () => {
    const person = peopleOf(
      teamView({
        members: [
          teamMember({
            id: 'c',
            name: 'C',
            role: 'PROFESSIONAL',
            twoFactorEnabled: true,
          }),
        ],
        invites: [],
      }),
    )[0];
    expect(actionsOf(person, holder).map(({ id }) => id)).not.toContain(
      'two-factor',
    );
    expect(lockOf(person, holder)?.full).toBe(
      'O 2FA desta pessoa só o suporte desliga, depois de confirmar a identidade.',
    );
  });
});

import {
  endedText,
  endOf,
  endOfAccess,
  minutesBetween,
  startedText,
} from './support-access-rules';

const at = (time: string) => new Date(`2026-12-22T${time}Z`);
const ANA = { name: 'Ana Lima', role: 'OWNER', isHolder: true } as const;
const PAULO = { name: 'Paulo', role: 'OWNER', isHolder: false } as const;
const FE = { name: 'Fê', role: 'RECEPTION', isHolder: false } as const;
const about = { staffName: 'Júlia Ramos', reason: 'agenda vazia' };

it('os avisos dizem quem, como quem, quanto durou e o motivo', () => {
  expect(startedText(about, ANA)).toEqual({
    title: 'Acesso de suporte iniciado',
    body: 'Júlia Ramos, do suporte da DaskClinic, entrou vendo como Ana Lima (Dono(a) titular). Motivo: agenda vazia.',
  });
  expect(
    endedText(about, [PAULO], { minutes: 12, wasUnlocked: false }),
  ).toEqual({
    title: 'Acesso de suporte encerrado',
    body: 'Júlia Ramos, do suporte da DaskClinic, terminou o acesso em que via como Paulo (Dono(a)). Durou 12 min, só leitura. Motivo: agenda vazia.',
  });
});

it('junta quem foi visto, sem repetir, e não dobra o ponto do motivo', () => {
  const { body } = endedText(
    { ...about, reason: 'Não abre?' },
    [ANA, FE, PAULO, ANA],
    { minutes: 0, wasUnlocked: true },
  );
  expect(body).toContain(
    'via como Ana Lima (Dono(a) titular), Fê (Recepção) e Paulo (Dono(a)).',
  );
  expect(body).toMatch(
    /Durou menos de 1 min, com alterações liberadas\. Motivo: Não abre\?$/,
  );
});

it('a espera pela renovação não conta na duração', () => {
  expect(endOf(at('12:15:00'), at('12:19:00'))).toEqual(at('12:15:00'));
  expect(endOf(at('12:15:00'), at('12:04:00'))).toEqual(at('12:04:00'));
  expect(minutesBetween(at('12:00:00'), at('12:12:20'))).toBe(12);
});

it('o acesso termina pelo prazo, pela pessoa vista ou por quem entrou', () => {
  const fine = {
    expiresAt: at('12:15:00'),
    ...{ staffIsActive: true, memberIsActive: true, hasSession: true },
  };
  expect(endOfAccess(fine, at('12:19:59'))).toBeNull();
  expect(endOfAccess(fine, at('12:20:00'))).toBe('EXPIRED');
  const now = at('12:01:00');
  expect(endOfAccess({ ...fine, memberIsActive: false }, now)).toBe(
    'MEMBER_GONE',
  );
  expect(endOfAccess({ ...fine, staffIsActive: false }, now)).toBe(
    'SESSION_ENDED',
  );
  expect(endOfAccess({ ...fine, hasSession: false }, now)).toBe(
    'SESSION_ENDED',
  );
});

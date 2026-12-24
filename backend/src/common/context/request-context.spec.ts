import { setTimeout as sleep } from 'node:timers/promises';
import {
  currentRequestContext,
  runAsClinic,
  runAsSystem,
  runAsUser,
  runAsUserInClinic,
  runInRequestContext,
  setRequestIdentity,
  type StaffRole,
} from './request-context';

const CLINIC_A = '0b5f6c1e-7d39-4a8e-9a51-1f0a8f3e2c11';
const CLINIC_B = '3e8d1f20-5a6b-4c7d-8e9f-a0b1c2d3e4f5';
const USER_A = '6d2a7b90-3c4e-4f1a-8b7d-5e9c0a1b2c33';
const SUPPORT_A = '9c0d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f';
const SUPPORT = {
  accessId: SUPPORT_A,
  clinicId: CLINIC_A,
  staffId: USER_A,
  viewedAsUserId: USER_A,
};

/** Um UUID diferente para cada número. */
const uuid = (n: number) =>
  `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;

describe('contexto da requisição', () => {
  it('fica vazio fora de uma requisição e dos runAs', () => {
    expect(currentRequestContext()).toBeUndefined();
  });

  it('runAsSystem: o papel SYSTEM, sem clínica nem usuário', () => {
    const store = runAsSystem(() => currentRequestContext());

    expect(store).toEqual({ kind: 'system', platformRole: 'SYSTEM' });
    expect(Object.isFrozen(store)).toBe(true);
  });

  it('runAsClinic: só a clínica, sem papel da plataforma', () => {
    const store = runAsClinic(CLINIC_A, () => currentRequestContext());

    expect(store).toEqual({ kind: 'clinic', clinicId: CLINIC_A });
    expect(store?.platformRole).toBeUndefined();
    expect(Object.isFrozen(store)).toBe(true);
  });

  it('runAsUser: só o usuário', () => {
    const store = runAsUser(USER_A, () => currentRequestContext());

    expect(store).toEqual({ kind: 'user', userId: USER_A });
    expect(Object.isFrozen(store)).toBe(true);
  });

  it.each([
    '',
    '   ',
    undefined,
    null,
    42,
    'clinica-a',
    'maria@exemplo.com',
    CLINIC_A.toUpperCase(),
    ` ${CLINIC_A}`,
    `${CLINIC_A}\u0000`,
    CLINIC_A.replace(/-/g, ''),
  ])('recusa o id que não é UUID em minúsculas (%p)', (id) => {
    const callback = jest.fn();

    expect(() => runAsClinic(id as string, callback)).toThrow(
      'runAsClinic() precisa de um id em UUID, com letras minúsculas.',
    );
    expect(() => runAsUser(id as string, callback)).toThrow(
      'runAsUser() precisa de um id em UUID, com letras minúsculas.',
    );
    expect(callback).not.toHaveBeenCalled();
  });

  it('devolve o valor do callback, também de um callback assíncrono', async () => {
    expect(runAsSystem(() => 7)).toBe(7);
    await expect(runAsClinic(CLINIC_A, async () => 'ok')).resolves.toBe('ok');
  });

  it('segue com o contexto depois de um await', async () => {
    const store = await runAsClinic(CLINIC_A, async () => {
      await sleep(5);
      return currentRequestContext();
    });

    expect(store).toEqual({ kind: 'clinic', clinicId: CLINIC_A });
  });

  it('um runAs dentro de outro vale só para o próprio callback', () => {
    runInRequestContext(() => {
      setRequestIdentity({ userId: USER_A, clinicId: CLINIC_A });

      const inside = runAsSystem(() => currentRequestContext());

      expect(inside?.kind).toBe('system');
      expect(currentRequestContext()).toEqual({
        kind: 'request',
        userId: USER_A,
        clinicId: CLINIC_A,
      });
    });
    expect(currentRequestContext()).toBeUndefined();
  });

  it('dois contextos ao mesmo tempo não se misturam', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => uuid(i));

    const seen = await Promise.all(
      ids.map((id, i) =>
        runAsClinic(id, async () => {
          await sleep(20 - i);
          return currentRequestContext()?.clinicId;
        }),
      ),
    );

    expect(seen).toEqual(ids);
  });
});

describe('contexto de uma requisição', () => {
  it('nasce vazio: sem usuário, clínica ou papel', () => {
    const store = runInRequestContext(() => currentRequestContext());

    expect(store).toEqual({ kind: 'request' });
  });

  it('o setRequestIdentity grava quem pede, e pode completar depois', () => {
    const store = runInRequestContext(() => {
      setRequestIdentity({ userId: USER_A });
      setRequestIdentity({
        clinicId: CLINIC_A,
        platformRole: 'ATTENDANT',
        support: SUPPORT,
      });
      return currentRequestContext();
    });

    expect(store).toEqual({
      kind: 'request',
      userId: USER_A,
      clinicId: CLINIC_A,
      platformRole: 'ATTENDANT',
      support: SUPPORT,
    });
  });

  it('o acesso de suporte continua valendo ao trocar de contexto', () => {
    runInRequestContext(() => {
      setRequestIdentity({ support: SUPPORT });
      const inside = [
        runAsSystem(currentRequestContext),
        runAsClinic(CLINIC_A, currentRequestContext),
        runAsUser(USER_A, currentRequestContext),
        runAsUserInClinic(USER_A, CLINIC_A, currentRequestContext),
      ];
      for (const store of inside) expect(store?.support).toEqual(SUPPORT);
    });
    expect(runAsSystem(currentRequestContext)).not.toHaveProperty('support');
  });

  it('recusa um acesso de suporte com um id que não é UUID', () => {
    runInRequestContext(() => {
      expect(() =>
        setRequestIdentity({ support: { ...SUPPORT, staffId: 'x' } }),
      ).toThrow('setRequestIdentity({ support }) precisa de um id em UUID');
      expect(currentRequestContext()).toEqual({ kind: 'request' });
    });
  });

  it('cada requisição tem o seu contexto', () => {
    const first = runInRequestContext(() => {
      setRequestIdentity({ clinicId: CLINIC_A });
      return currentRequestContext();
    });
    const second = runInRequestContext(() => currentRequestContext());

    expect(first?.clinicId).toBe(CLINIC_A);
    expect(second).toEqual({ kind: 'request' });
  });

  it('o setRequestIdentity não vale fora de uma requisição', () => {
    expect(() => setRequestIdentity({ userId: USER_A })).toThrow(
      'setRequestIdentity() só vale dentro de uma requisição HTTP',
    );
  });

  it.each([
    ['runAsSystem', (fn: () => void) => runAsSystem(fn)],
    ['runAsClinic', (fn: () => void) => runAsClinic(CLINIC_A, fn)],
    ['runAsUser', (fn: () => void) => runAsUser(USER_A, fn)],
  ])('o setRequestIdentity não muda o %s', (_name, run) => {
    run(() => {
      expect(() => setRequestIdentity({ clinicId: CLINIC_B })).toThrow(
        'setRequestIdentity() só vale dentro de uma requisição HTTP',
      );
    });
  });

  it('uma requisição nunca recebe o papel SYSTEM nem um papel desconhecido', () => {
    runInRequestContext(() => {
      for (const role of ['SYSTEM', 'ADMIN', '']) {
        expect(() =>
          setRequestIdentity({ platformRole: role as StaffRole }),
        ).toThrow('Papel da plataforma inválido numa requisição');
      }
      expect(currentRequestContext()).toEqual({ kind: 'request' });
    });
  });

  it.each(['userId', 'clinicId'] as const)(
    'recusa o %s que não é UUID em minúsculas, sem repetir o valor',
    (key) => {
      runInRequestContext(() => {
        for (const value of [' ', 'maria@exemplo.com', USER_A.toUpperCase()]) {
          let message = '';
          try {
            setRequestIdentity({ [key]: value });
          } catch (err: unknown) {
            message = (err as Error).message;
          }
          expect(message).toBe(
            `setRequestIdentity({ ${key} }) precisa de um id em UUID, com letras minúsculas.`,
          );
        }
        expect(currentRequestContext()).toEqual({ kind: 'request' });
      });
    },
  );
});

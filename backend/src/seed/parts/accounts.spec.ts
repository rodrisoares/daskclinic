import { TEST_AUTH_ENV } from '../../test/api/test-api';
import type { SeedContext } from '../seed-part';
import { accounts, clinics, EXAMPLE_PEOPLE } from './accounts';

type Row = Record<string, unknown>;

/** Uma transação que só anota o que seria gravado. */
function recorder() {
  const saved: Record<string, Row[]> = {};
  const table = (name: string) => ({
    upsert: ({ create }: { create: Row }) => {
      (saved[name] ??= []).push(create);
      return Promise.resolve(create);
    },
    deleteMany: () => Promise.resolve({ count: 0 }),
    updateMany: () => Promise.resolve({ count: 0 }),
  });
  const tx = {
    clinic: table('clinic'),
    user: table('user'),
    userTwoFactor: table('userTwoFactor'),
    emailChangeRequest: table('emailChangeRequest'),
    clinicMember: table('clinicMember'),
    ownershipTransfer: table('ownershipTransfer'),
    twoFactorRequirement: table('twoFactorRequirement'),
  };
  return { saved, tx };
}

const NOW = new Date('2026-12-22T12:00:00Z');

describe('contas de exemplo', () => {
  const env = { ...process.env };
  beforeAll(() => Object.assign(process.env, TEST_AUTH_ENV));
  afterAll(() => {
    process.env = env;
  });

  it('gravam as três clínicas e uma conta por pessoa', async () => {
    const { saved, tx } = recorder();
    const context = { tx, now: NOW } as unknown as SeedContext;

    expect(await clinics.run(context)).toBe(3);
    expect(await accounts.run(context)).toBe(EXAMPLE_PEOPLE.length);

    const temporary = saved.user.filter((user) => user.mustChangePassword);
    expect(temporary.map((user) => user.name)).toEqual(['Lucas Pereira']);
    expect(temporary[0].tempPasswordExpiresAt).toEqual(
      new Date('2026-12-23T12:00:00Z'),
    );
    // Só a Júlia tem a verificação em duas etapas.
    const julia = saved.user.find((user) => user.name === 'Júlia Ramos');
    expect(saved.userTwoFactor.map((row) => row.userId)).toEqual([julia?.id]);
  });

  it('cada clínica tem um titular só, e ninguém repete o e-mail', async () => {
    const { saved, tx } = recorder();
    const context = { tx, now: NOW } as unknown as SeedContext;
    await clinics.run(context);
    await accounts.run(context);

    const holders = saved.clinicMember.filter((member) => member.isHolder);
    expect(new Set(holders.map((member) => member.clinicId)).size).toBe(3);
    expect(holders).toHaveLength(3);
    expect(new Set(saved.user.map((user) => user.email)).size).toBe(
      saved.user.length,
    );
  });
});

import type { SeedContext } from '../seed-part';
import { clinicId, userId } from './accounts';
import { supportAccess } from './support-access';

it('grava o acesso que a Júlia fez, já encerrado, como a Fernanda', async () => {
  const saved: Record<string, unknown>[] = [];
  const upsert = ({ create }: { create: Record<string, unknown> }) =>
    Promise.resolve(saved.push(create));
  const tx = { supportAccess: { upsert }, supportAccessView: { upsert } };
  const now = new Date('2026-12-24T12:00:00Z');
  expect(await supportAccess.run({ tx, now } as unknown as SeedContext)).toBe(
    1,
  );

  const [access, view] = saved;
  expect(access).toMatchObject({
    ...{ clinicId: clinicId('modelo'), platformUserId: userId('julia') },
    ...{ startedAt: new Date('2026-12-10T12:00:00Z'), endedReason: 'MANUAL' },
    endedAt: new Date('2026-12-10T12:12:00Z'),
  });
  expect(view).toMatchObject({
    ...{ supportAccessId: access.id, userId: userId('fernanda') },
    ...{ role: 'RECEPTION', wasUnlocked: false },
  });
});

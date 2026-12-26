import type { SeedContext } from '../seed-part';
import { clinicId, userId } from './accounts';
import { team } from './team';

type Row = Record<string, unknown>;

it('grava o convite pendente, o vencido com pedido e a vaga que a Ana criou', async () => {
  const invites: Row[] = [];
  const changes: Row[] = [];
  const none = () => Promise.resolve({ count: 0 });
  const tx = {
    ...{ workSchedule: { deleteMany: none } },
    ...{ professionalService: { deleteMany: none } },
    ...{ professionalProfile: { deleteMany: none } },
    clinicMember: { deleteMany: none },
    clinicInvite: {
      updateMany: none,
      upsert: ({ create }: { create: Row }) =>
        Promise.resolve(invites.push(create)),
    },
    seatChange: {
      createMany: ({ data }: { data: Row[] }) =>
        Promise.resolve(changes.push(...data)),
    },
  };
  const now = new Date('2026-12-23T12:00:00Z');
  expect(await team.run({ tx, now } as unknown as SeedContext)).toBe(2);

  expect(
    invites.map((row) => [
      row.email,
      (row.expiresAt as Date) > now,
      row.newInviteRequestedAt,
    ]),
  ).toEqual([
    ['marina.castro@exemplo.com', true, null],
    ['tatiane.moura@exemplo.com', false, new Date('2026-12-22T12:00:00Z')],
  ]);
  expect(changes).toMatchObject([
    { clinicId: clinicId('modelo'), fromSeats: 3, toSeats: 4 },
  ]);
  expect(changes[0].changedById).toBe(userId('ana'));
});

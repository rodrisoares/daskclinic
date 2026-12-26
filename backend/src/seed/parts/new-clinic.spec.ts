import type { SeedContext } from '../seed-part';
import { HOLDER_INVITE_ID, NEW_CLINIC_ID, newClinic } from './new-clinic';

it('a clínica espera o aceite: sem ninguém dentro e com o teste parado', async () => {
  const saved: Record<string, unknown>[] = [];
  const cleaned: string[] = [];
  const upsert = ({ create }: { create: Record<string, unknown> }) =>
    saved.push(create);
  const deleteMany = (name: string) => () => cleaned.push(name);
  const tx = {
    ...{ clinic: { upsert }, subscription: { upsert } },
    clinicInvite: { upsert },
    workSchedule: { deleteMany: deleteMany('schedules') },
    professionalService: { deleteMany: deleteMany('links') },
    professionalProfile: { deleteMany: deleteMany('profiles') },
    clinicMember: { deleteMany: deleteMany('members') },
    subscriptionNotice: { deleteMany: deleteMany('notices') },
    priceChange: { deleteMany: deleteMany('prices') },
  };
  const now = new Date('2026-12-22T12:00:00Z');
  await newClinic.run({ tx, now } as unknown as SeedContext);
  expect(cleaned).toEqual([
    ...['schedules', 'links', 'profiles', 'members', 'notices', 'prices'],
  ]);
  expect(saved).toMatchObject([
    { id: NEW_CLINIC_ID, name: 'Espaço Vitta Estética' },
    { status: 'TRIAL', trialEndsAt: null },
    {
      ...{ id: HOLDER_INVITE_ID, becomesHolder: true, status: 'PENDING' },
      expiresAt: new Date('2026-12-28T12:00:00Z'),
    },
  ]);
});

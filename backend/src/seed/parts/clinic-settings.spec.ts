import type { SeedContext } from '../seed-part';
import { clinicId } from './accounts';
import { clinicSettings, nextOccurrence } from './clinic-settings';
import { NEW_CLINIC_ID } from './new-clinic';

type Args = { where?: object; data?: unknown; create?: object };

it('só a Clínica Modelo vem preenchida, com os feriados no futuro', async () => {
  const calls: [string, Args][] = [];
  // Um cliente que só anota o que foi pedido.
  const tx = new Proxy(
    {},
    {
      get: (_tx, table: string) =>
        new Proxy(
          {},
          {
            get: (_table, method: string) => (args: Args) => {
              calls.push([`${table}.${method}`, args]);
              return Promise.resolve();
            },
          },
        ),
    },
  );
  const now = new Date('2026-12-25T12:00:00Z');
  const count = await clinicSettings.run({ tx, now } as unknown as SeedContext);
  expect(count).toBe(8);

  const of = (name: string) =>
    calls.filter(([call]) => call === name).map(([, args]) => args);
  const clinics = of('clinic.update');
  expect(clinics).toHaveLength(8);
  const filled = clinics.filter(
    ({ data }) => (data as { document: string | null }).document,
  );
  expect(filled).toMatchObject([
    { where: { id: clinicId('modelo') }, data: { city: 'São Paulo' } },
  ]);
  // As clínicas novas recomeçam o passo a passo, sem o que ele criou antes.
  const toStart = [clinicId('aurora'), NEW_CLINIC_ID];
  expect(
    clinics
      .filter(
        ({ data }) => (data as { onboardingStep: number }).onboardingStep === 1,
      )
      .map(({ where }) => where),
  ).toEqual(toStart.map((id) => ({ id })));
  expect(of('service.deleteMany').map(({ where }) => where)).toEqual(
    toStart.map((id) => ({ clinicId: id })),
  );
  expect(
    of('businessHours.createMany').map(({ data }) => (data as object[]).length),
  ).toEqual([6, 5, 5, 5, 5, 5, 5, 5]);
  expect(of('clinicClosure.upsert').map(({ create }) => create)).toMatchObject([
    { scope: 'MUNICIPAL', startDate: new Date('2027-01-25') },
    { scope: 'STATE', startDate: new Date('2027-07-09') },
  ]);
});

it('a próxima data de um feriado conta com hoje, no dia de Brasília', () => {
  const next = (monthDay: string, now: string) =>
    nextOccurrence(monthDay, new Date(now)).toISOString().slice(0, 10);
  expect(next('01-25', '2027-01-25T12:00:00Z')).toBe('2027-01-25');
  expect(next('01-25', '2027-01-26T02:00:00Z')).toBe('2027-01-25');
  expect(next('01-25', '2027-01-26T03:00:00Z')).toBe('2028-01-25');
});

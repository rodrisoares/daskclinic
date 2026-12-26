import type { SeedContext } from '../seed-part';
import { clinicId, EXAMPLE_PEOPLE } from './accounts';
import { EXAMPLE_PROFESSIONALS, professionals } from './professionals';
import { EXAMPLE_SERVICES, serviceId } from './services';

type Row = Record<string, unknown>;
type Step = { id: string; text: string };

/** O protocolo da clínica no exemplo, com um id por passo. */
const clinicSteps = (id: string): Step[] =>
  (
    EXAMPLE_SERVICES.find(({ key }) => serviceId(key) === id)?.protocol
      ?.steps ?? []
  ).map((text, i) => ({ id: `passo-${i + 1}`, text }));

/** Só o que o seed usa: quem está nas clínicas já tem perfil. */
async function run() {
  const profiles: Row[] = [];
  const schedules: Row[] = [];
  const links: Row[] = [];
  const versions: Row[] = [];
  const none = () => Promise.resolve({ count: 0 });
  const nothing = () => Promise.resolve([]);
  const keep = (rows: Row[]) => (args: { data: Row[] }) =>
    Promise.resolve(rows.push(...args.data));
  const tx = {
    clinicMember: {
      findMany: () => Promise.resolve([{ id: 'vínculo' }]),
      findFirst: () => Promise.resolve(null),
    },
    businessHours: { findMany: nothing },
    professionalProfile: {
      update: ({ where, data }: { where: Row; data: Row }) => {
        const key = where.clinicId_memberId as Row;
        profiles.push({ ...key, ...data });
        return Promise.resolve({ id: `perfil-${profiles.length}` });
      },
    },
    workSchedule: {
      ...{ deleteMany: none, findMany: nothing },
      createMany: keep(schedules),
    },
    professionalService: {
      ...{ deleteMany: none, createMany: keep(links) },
      updateMany: ({ where, data }: { where: Row; data: Row }) =>
        Promise.resolve(versions.push({ ...where, ...data })),
    },
    service: {
      findUniqueOrThrow: ({ where }: { where: { id: string } }) =>
        Promise.resolve({ protocolSteps: clinicSteps(where.id) }),
    },
  };
  const now = new Date('2026-12-25T12:00:00Z');
  const count = await professionals.run({ tx, now } as unknown as SeedContext);
  return { count, profiles, schedules, links, versions };
}

it('os da Clínica Modelo vêm como nas telas, e os outros como nascem', async () => {
  const { count, profiles, schedules, links } = await run();
  expect(count).toBe(profiles.length);
  const modelo = profiles.filter((row) => row.clinicId === clinicId('modelo'));
  expect(modelo.map((row) => row.displayName).sort()).toEqual(
    Object.values(EXAMPLE_PROFESSIONALS)
      .map(({ displayName }) => displayName)
      .sort(),
  );
  expect(modelo.every((row) => row.showOnline)).toBe(true);
  const others = profiles.filter((row) => !modelo.includes(row));
  const names = EXAMPLE_PEOPLE.map(({ name }) => name);
  expect(others.length).toBeGreaterThan(0);
  for (const row of others) {
    expect(row).toMatchObject({ showOnline: false, council: null });
    expect(names).toContain(row.displayName);
  }
  // Ana: 10 períodos. Carla e Beatriz: 11.
  expect(schedules).toHaveLength(32);
  expect(links).toHaveLength(7 + 7 + 10);
  expect(links.filter((row) => row.priceCents)).toMatchObject([
    { serviceId: serviceId('peeling-quimico'), priceCents: 32000 },
  ]);
});

it('os serviços de quem atende existem no catálogo', () => {
  const keys = EXAMPLE_SERVICES.map(({ key }) => key);
  for (const { services } of Object.values(EXAMPLE_PROFESSIONALS)) {
    expect(keys).toEqual(expect.arrayContaining(services));
  }
});

it('as versões próprias são de antes da última mudança da clínica', async () => {
  const { versions } = await run();
  const of = (key: string) =>
    versions.find((row) => row.serviceId === serviceId(key)) as Row;
  expect(versions).toHaveLength(2);
  const cleaning = of('limpeza-de-pele');
  const seen = cleaning.protocolSeenSteps as Step[];
  const now = clinicSteps(serviceId('limpeza-de-pele'));
  // De lá para cá, a clínica mudou o passo 3 e pôs o 7.
  expect(seen).toHaveLength(6);
  expect(
    now.slice(0, 6).filter(({ text }, i) => text !== seen[i].text),
  ).toEqual([now[2]]);
  const own = cleaning.protocolSteps as Step[];
  expect(own.map(({ id }) => id).slice(0, 6)).toEqual(seen.map(({ id }) => id));
  expect(own[6].id).not.toBe(now[6].id);
  expect(of('preenchimento-labial').protocolSeenSteps).toHaveLength(8);
});

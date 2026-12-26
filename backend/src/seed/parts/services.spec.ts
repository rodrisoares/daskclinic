import type { SeedContext } from '../seed-part';
import { clinicId } from './accounts';
import { EXAMPLE_SERVICES, serviceId, services } from './services';

type Row = Record<string, unknown> & { id: string; name: string };
type Args = { where: Record<string, unknown>; create?: Row; update?: Row };

/** Só o que o seed usa: os nomes dos outros serviços, e o que foi gravado. */
async function run(others: string[] = []) {
  const saved: Row[] = [];
  const categories: Row[] = [];
  const tx = {
    $queryRaw: (_sql: unknown, names: string[]) =>
      Promise.resolve(names.map((name) => ({ key: name.toLowerCase() }))),
    serviceCategory: {
      upsert: ({ create }: Args) => {
        const row = { ...create, id: `cat-${categories.length}` } as Row;
        categories.push(row);
        return Promise.resolve(row);
      },
    },
    service: {
      updateMany: () => Promise.resolve({ count: 0 }),
      findMany: () => Promise.resolve(others.map((name) => ({ name }))),
      upsert: ({ create }: Args) => Promise.resolve(saved.push(create as Row)),
    },
  };
  const now = new Date('2026-12-25T12:00:00Z');
  const count = await services.run({ tx, now } as unknown as SeedContext);
  return { count, saved, categories };
}
const named = (rows: Row[], key: string) =>
  rows.find(({ id }) => id === serviceId(key)) as Row;

it('os 17 serviços são da Clínica Modelo, e as 8 clínicas têm as categorias', async () => {
  const { count, saved, categories } = await run();
  expect(count).toBe(17);
  expect(new Set(saved.map((row) => row.clinicId))).toEqual(
    new Set([clinicId('modelo')]),
  );
  expect(categories).toHaveLength(8 * 5);
  expect(saved.map(({ name }) => name)).toEqual(
    EXAMPLE_SERVICES.map(({ name }) => name),
  );
  expect(named(saved, 'preenchimento-labial')).toMatchObject({
    ...{ priceCents: 135000, color: '#D6457A', waitStartMinutes: 25 },
    protocolUpdatedAt: new Date('2026-12-02T13:00:00Z'),
  });
  expect(named(saved, 'retorno')).toMatchObject({
    ...{ consultationKind: 'RETURN', color: '#475467', isActive: true },
  });
  expect(named(saved, 'peeling-de-diamante').isActive).toBe(false);
});

it('o exemplo cede o nome a um serviço da pessoa', async () => {
  const { saved } = await run([
    ...['retorno', 'Skinbooster', 'Skinbooster (exemplo)', 'Outro'],
  ]);
  expect(named(saved, 'retorno').name).toBe('Retorno (exemplo)');
  expect(named(saved, 'skinbooster').name).toBe('Skinbooster (exemplo 2)');
});

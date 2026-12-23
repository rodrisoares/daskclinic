import type { SeedContext } from '../seed-part';
import {
  type AcceptedKind,
  pendingVersions,
  type VersionRow,
} from '../../modules/legal/legal-documents';
import { clinicId, EXAMPLE_PEOPLE, userId } from './accounts';
import { legal } from './legal';

type Row = Record<string, unknown>;
const NOW = new Date('2026-12-22T12:00:00Z');

async function seed() {
  const versions: Row[] = [];
  const acceptances: Row[] = [];
  const tx = {
    legalDocumentVersion: {
      upsert: ({ create }: { create: Row }) =>
        Promise.resolve(versions.push(create)),
    },
    legalAcceptance: {
      deleteMany: () => Promise.resolve({ count: 0 }),
      createMany: ({ data }: { data: Row[] }) =>
        Promise.resolve(acceptances.push(...data)),
    },
  };
  const saved = await legal.run({ tx, now: NOW } as unknown as SeedContext);
  const rows = versions.map((version) => ({
    ...version,
    acceptances: acceptances.filter((row) => row.versionId === version.id),
  })) as unknown as VersionRow[];
  return { saved, versions, acceptances, rows };
}

/** O que cada pessoa vê em cada clínica dela. */
const missing = (rows: VersionRow[]) =>
  EXAMPLE_PEOPLE.flatMap(({ key, members = [] }) =>
    members.flatMap(({ clinic, isHolder = false }) =>
      pendingVersions(rows, {
        userId: userId(key),
        clinicId: clinicId(clinic),
        isHolder,
        openedAt: NOW,
      }).map(({ current, accepted }) => [
        `${key} (${clinic})`,
        `${current.kind as AcceptedKind} ${current.version}`,
        accepted.map(({ version }) => version),
      ]),
    ),
  );

it('deixa um caso de cada: os Termos novos, o contrato novo e o primeiro aceite', async () => {
  const { rows } = await seed();
  expect(missing(rows)).toEqual([
    ['carla (modelo)', 'TERMS_OF_USE 2', [1]],
    ['carla (jardins)', 'TERMS_OF_USE 2', [1]],
    ['lucas (modelo)', 'TERMS_OF_USE 2', []],
    ['lucas (modelo)', 'PRIVACY_POLICY 1', []],
    ['marina (aurora)', 'DATA_PROCESSING_AGREEMENT 2', [1]],
  ]);
});

it('todo texto é provisório, e nenhum aceite vem antes da versão', async () => {
  const { saved, versions, acceptances } = await seed();
  expect(saved).toBe(5);
  for (const { id, isProvisional, effectiveAt, body } of versions) {
    expect(isProvisional).toBe(true);
    expect(body).toMatch(/^## /);
    for (const row of acceptances.filter((item) => item.versionId === id)) {
      expect(row.acceptedAt).not.toBeUndefined();
      expect((row.acceptedAt as Date) >= (effectiveAt as Date)).toBe(true);
    }
  }
});

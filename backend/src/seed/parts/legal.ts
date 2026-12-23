import type { AcceptedKind } from '../../modules/legal/legal-documents';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId, EXAMPLE_PEOPLE, userId } from './accounts';
import { EXAMPLE_VERSIONS } from './example-legal-texts';

const DAY_MS = 24 * 60 * 60_000;
const FIRST_EFFECTIVE_AT = new Date('2026-09-01T03:00:00Z');

const versionId = (kind: AcceptedKind, version: number) =>
  seedId(`legal:${kind}:${version}`);

/**
 * O que cada pessoa já aceitou. Carla ainda não aceitou os Termos novos, e
 * Marina, titular, o contrato novo. Lucas nunca entrou e não aceitou nada.
 */
const ACCEPTED: readonly {
  person: string;
  clinic: ClinicKey;
  kind: AcceptedKind;
  versions: readonly number[];
}[] = [
  ...(
    ['ana', 'paulo', 'fernanda', 'carla', 'beatriz', 'marina-torres'] as const
  ).flatMap((person) => [
    {
      person,
      clinic: 'modelo' as const,
      kind: 'TERMS_OF_USE' as const,
      versions: person === 'carla' ? [1] : [1, 2],
    },
    {
      person,
      clinic: 'modelo' as const,
      kind: 'PRIVACY_POLICY' as const,
      versions: [1],
    },
  ]),
  ...(['modelo', 'jardins'] as const).map((clinic) => ({
    person: 'ana',
    clinic,
    kind: 'DATA_PROCESSING_AGREEMENT' as const,
    versions: [1, 2],
  })),
  // As clínicas de cada situação abrem direto, sem nada a aceitar.
  ...(
    [
      ['renata', 'atrasada'],
      ['sofia', 'leitura'],
      ['diego', 'leitura'],
      ['larissa', 'leitura'],
      ['helena', 'cancelada'],
      ['vera', 'bloqueada'],
    ] as const
  ).flatMap(([person, clinic]) => [
    { person, clinic, kind: 'TERMS_OF_USE' as const, versions: [1, 2] },
    { person, clinic, kind: 'PRIVACY_POLICY' as const, versions: [1] },
    ...(person === 'diego' || person === 'larissa'
      ? []
      : [
          {
            ...{ person, clinic, versions: [1, 2] },
            kind: 'DATA_PROCESSING_AGREEMENT' as const,
          },
        ]),
  ]),
  {
    person: 'marina',
    clinic: 'aurora',
    kind: 'TERMS_OF_USE',
    versions: [1, 2],
  },
  { person: 'marina', clinic: 'aurora', kind: 'PRIVACY_POLICY', versions: [1] },
  {
    person: 'marina',
    clinic: 'aurora',
    kind: 'DATA_PROCESSING_AGREEMENT',
    versions: [1],
  },
];

export const legal: SeedPart = {
  name: 'documentos',
  async run({ tx, now }) {
    for (const { kind, version, changeItems, ...text } of EXAMPLE_VERSIONS) {
      const id = versionId(kind, version);
      const data = {
        ...text,
        kind,
        version,
        changeItems: changeItems.map((item) => ({ ...item })),
        isProvisional: true,
        effectiveAt: version === 1 ? FIRST_EFFECTIVE_AT : now,
        createdById: userId('bruno'),
      };
      await tx.legalDocumentVersion.upsert({
        where: { id },
        create: { id, ...data },
        update: data,
      });
    }
    // Quem aceitou ao testar volta a ver a tela.
    await tx.legalAcceptance.deleteMany({
      where: {
        userId: { in: EXAMPLE_PEOPLE.map(({ key }) => userId(key)) },
        versionId: {
          in: EXAMPLE_VERSIONS.map(({ kind, version }) =>
            versionId(kind, version),
          ),
        },
      },
    });
    await tx.legalAcceptance.createMany({
      data: ACCEPTED.flatMap(({ person, clinic, kind, versions }) =>
        versions.map((version) => ({
          id: seedId(`acceptance:${person}:${clinic}:${kind}:${version}`),
          versionId: versionId(kind, version),
          userId: userId(person),
          clinicId: clinicId(clinic),
          acceptedAt: version === 1 ? firstAccess(person, clinic, now) : now,
        })),
      ),
    });
    return EXAMPLE_VERSIONS.length;
  },
};

/** A primeira versão foi aceita ao entrar na clínica, ou quando começou. */
function firstAccess(person: string, clinic: ClinicKey, now: Date): Date {
  const [{ joinedDaysAgo }] = EXAMPLE_PEOPLE.flatMap(({ key, members = [] }) =>
    key === person ? members : [],
  ).filter((member) => member.clinic === clinic);
  const joinedAt = now.getTime() - joinedDaysAgo * DAY_MS;
  return new Date(Math.max(joinedAt, FIRST_EFFECTIVE_AT.getTime()));
}

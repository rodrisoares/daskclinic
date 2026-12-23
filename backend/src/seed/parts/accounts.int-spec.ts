import type { PrismaClient } from '@prisma/client';
import { compare } from 'bcrypt';
import { hashRecoveryCode } from '../../modules/auth/two-factor/recovery-codes';
import { matchTotp, totpCodeAt } from '../../modules/auth/two-factor/totp';
import { openTotpSecret } from '../../modules/auth/two-factor/totp-secret';
import { testDatabaseUrl } from '../../test/integration/test-database';
import { createTestPrisma } from '../../test/integration/test-prisma';
import { runSeed } from '../run-seed';
import {
  accounts,
  clinics,
  EXAMPLE_PASSWORD,
  EXAMPLE_PEOPLE,
  EXAMPLE_RECOVERY_CODES,
  EXAMPLE_TOTP_SECRET,
} from './accounts';

let prisma: PrismaClient;
const NOW = new Date('2026-12-22T12:00:00Z');
const emails = EXAMPLE_PEOPLE.map(({ email }) => email);
const seed = () =>
  runSeed({
    url: testDatabaseUrl(),
    env: {},
    parts: [clinics, accounts],
    now: NOW,
    log: jest.fn(),
  });
const people = () =>
  prisma.user.findMany({
    where: { email: { in: emails } },
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      passwordHash: true,
      platformRole: true,
      isActive: true,
      mustChangePassword: true,
      tempPasswordExpiresAt: true,
      tempPasswordSetBy: { select: { name: true } },
      twoFactor: true,
      memberships: {
        orderBy: { clinic: { name: 'asc' } },
        select: {
          role: true,
          isHolder: true,
          alsoAttends: true,
          isActive: true,
          lastAccessAt: true,
          clinic: { select: { name: true } },
        },
      },
    },
  });

beforeAll(async () => {
  prisma = createTestPrisma();
  await seed();
});
afterAll(() => prisma.$disconnect());

it('grava cada pessoa no papel e nas clínicas dela, todas com a mesma senha', async () => {
  const rows = await people();
  expect(
    rows.map(({ name, platformRole, memberships }) => [
      name,
      platformRole,
      ...memberships.map(
        ({ clinic, role, isHolder, alsoAttends }) =>
          `${clinic.name}: ${role}${isHolder ? ' titular' : ''}${alsoAttends ? ' atende' : ''}`,
      ),
    ]),
  ).toEqual([
    [
      'Ana Lima',
      null,
      'Clínica Modelo: OWNER titular atende',
      'Clínica Modelo Jardins: OWNER titular',
    ],
    ['Beatriz Melo', null, 'Clínica Modelo: PROFESSIONAL'],
    ['Bruno Teixeira', 'SUPER_ADMIN'],
    [
      'Carla Souza',
      null,
      'Clínica Modelo: PROFESSIONAL',
      'Clínica Modelo Jardins: PROFESSIONAL',
    ],
    ['Diego Nunes', null, 'Clínica Serena: RECEPTION'],
    ['Fernanda Lopes', null, 'Clínica Modelo: RECEPTION'],
    ['Helena Rocha', null, 'Studio Derme: OWNER titular atende'],
    ['Júlia Ramos', 'ATTENDANT'],
    ['Larissa Prado', null, 'Clínica Serena: PROFESSIONAL'],
    ['Lucas Pereira', null, 'Clínica Modelo: RECEPTION'],
    ['Marina Castro', null, 'Instituto Aurora: OWNER titular'],
    ['Marina Torres', null, 'Clínica Modelo: PROFESSIONAL'],
    ['Paulo Andrade', null, 'Clínica Modelo: OWNER'],
    ['Renata Dias', null, 'Espaço Bella Pele: OWNER titular atende'],
    ['Sofia Martins', null, 'Clínica Serena: OWNER titular atende'],
    ['Vera Campos', null, 'Pele & Laser Moema: OWNER titular'],
  ]);
  for (const { passwordHash } of rows) {
    expect(await compare(EXAMPLE_PASSWORD, passwordHash)).toBe(true);
  }
});

it('só a senha de Lucas é temporária, criada por Ana e com 24 horas', async () => {
  const rows = await people();
  expect(
    rows
      .filter((row) => row.mustChangePassword)
      .map((row) => [
        row.name,
        row.tempPasswordSetBy?.name,
        row.tempPasswordExpiresAt?.toISOString(),
      ]),
  ).toEqual([['Lucas Pereira', 'Ana Lima', '2026-12-23T12:00:00.000Z']]);
});

it('só Júlia tem o 2FA, que abre com a chave e os códigos do guia', async () => {
  const [julia, ...others] = (await people()).filter((row) => row.twoFactor);
  expect(others).toEqual([]);
  expect(julia.name).toBe('Júlia Ramos');
  const secret = openTotpSecret(julia.id, julia.twoFactor!.secretEncrypted);
  expect(secret).toBe(EXAMPLE_TOTP_SECRET);
  expect(matchTotp(secret, totpCodeAt(secret, Date.now()))).not.toBeNull();
  expect(julia.twoFactor!.recoveryCodeHashes).toEqual(
    EXAMPLE_RECOVERY_CODES.map(hashRecoveryCode),
  );
});

it('rodar de novo desfaz o que foi mudado nas contas de exemplo', async () => {
  const before = await people();
  const byName = (name: string) => before.find((row) => row.name === name)!.id;
  await prisma.user.update({
    where: { id: byName('Lucas Pereira') },
    data: {
      passwordHash: 'outra',
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      isActive: false,
    },
  });
  await prisma.userTwoFactor.create({
    data: {
      userId: byName('Bruno Teixeira'),
      secretEncrypted: 'x',
      enabledAt: NOW,
    },
  });
  await prisma.userTwoFactor.update({
    where: { userId: byName('Júlia Ramos') },
    data: { recoveryCodeHashes: [], lastUsedStep: 9 },
  });
  await prisma.clinicMember.updateMany({
    where: { userId: byName('Carla Souza') },
    data: { isActive: false, deactivatedAt: NOW, role: 'RECEPTION' },
  });

  await seed();

  // O hash da senha e a cifra mudam a cada vez, com o mesmo conteúdo.
  const plain = (rows: Awaited<ReturnType<typeof people>>) =>
    rows.map(({ passwordHash: _hash, twoFactor, ...row }) => ({
      ...row,
      twoFactor: twoFactor && [
        twoFactor.recoveryCodeHashes,
        twoFactor.lastUsedStep,
      ],
    }));
  expect(plain(await people())).toEqual(plain(before));
});

it('devolve a titularidade a quem a passou e deixa de exigir o 2FA', async () => {
  const clinic = await prisma.clinic.findFirstOrThrow({
    where: { name: 'Clínica Modelo' },
    select: { id: true, members: { where: { role: 'OWNER' } } },
  });
  const [from, to] = [...clinic.members].sort(
    (a, b) => Number(b.isHolder) - Number(a.isHolder),
  );
  const clinicId = clinic.id;
  await prisma.clinicMember.update({
    where: { id: from.id },
    data: { isHolder: false },
  });
  await prisma.clinicMember.update({
    where: { id: to.id },
    data: { isHolder: true },
  });
  await prisma.ownershipTransfer.create({
    data: {
      ...{ clinicId, fromUserId: from.userId, toUserId: to.userId },
      ...{ status: 'ACCEPTED', respondedAt: NOW },
    },
  });
  await prisma.twoFactorRequirement.create({
    data: { clinicId, role: 'RECEPTION', requiredById: from.userId },
  });

  await seed();

  const holder = await prisma.clinicMember.findFirstOrThrow({
    where: { clinicId, isHolder: true },
  });
  expect(holder.userId).toBe(from.userId);
  expect(await prisma.ownershipTransfer.count({ where: { clinicId } })).toBe(0);
  expect(await prisma.twoFactorRequirement.count({ where: { clinicId } })).toBe(
    0,
  );
});

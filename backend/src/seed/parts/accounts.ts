import type { ClinicRole, PlatformRole, Prisma } from '@prisma/client';
import { hash } from 'bcrypt';
import { authConfig } from '../../config/auth-config';
import { hashRecoveryCode } from '../../modules/auth/two-factor/recovery-codes';
import { sealTotpSecret } from '../../modules/auth/two-factor/totp-secret';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';

/*
 * As contas de exemplo. A senha, a chave e os códigos daqui são públicos e estão
 * no guia de instalação: o seed só grava num banco desta máquina.
 */

/** A senha de todas as contas de exemplo. */
export const EXAMPLE_PASSWORD = 'Modelo#2026';

/** O 2FA de quem já o tem configurado: a chave do aplicativo e os códigos. */
export const EXAMPLE_TOTP_SECRET = 'K5QWG3DJNZUWGZLYMFWXA3DFOJSXG5DF';
export const EXAMPLE_RECOVERY_CODES = [
  'X7PM-4QXB',
  '9TFB-2KWC',
  'H5NV-8RZA',
  'Q63D-5MYF',
  'W2XK-7PGN',
  'R8B7-3HQN',
  'M4TC-6WJS',
  'C9KQ-2DXW',
  'T5GH-8VBX',
  'B3WY-7CFP',
];

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const TEMP_PASSWORD_MS = 24 * HOUR_MS;

export type ClinicKey =
  | 'modelo'
  | 'jardins'
  | 'aurora'
  | 'atrasada'
  | 'leitura'
  | 'cancelada'
  | 'bloqueada';

const CLINICS: Record<ClinicKey, { name: string; slug: string }> = {
  modelo: { name: 'Clínica Modelo', slug: 'clinica-modelo' },
  jardins: { name: 'Clínica Modelo Jardins', slug: 'clinica-modelo-jardins' },
  aurora: { name: 'Instituto Aurora', slug: 'instituto-aurora' },
  // Uma clínica por situação da assinatura.
  atrasada: { name: 'Espaço Bella Pele', slug: 'espaco-bella-pele' },
  leitura: { name: 'Clínica Serena', slug: 'clinica-serena' },
  cancelada: { name: 'Studio Derme', slug: 'studio-derme' },
  bloqueada: { name: 'Pele & Laser Moema', slug: 'pele-e-laser-moema' },
};

interface ExampleMember {
  clinic: ClinicKey;
  role: ClinicRole;
  isHolder?: boolean;
  alsoAttends?: boolean;
  /** Há quantos dias saiu da equipe. Quem desativou foi a Ana. */
  deactivatedDaysAgo?: number;
  /** Há quantos dias entrou na clínica. */
  joinedDaysAgo: number;
  /** O último acesso, em horas antes do seed. */
  accessedHoursAgo?: number;
}

interface ExamplePerson {
  key: string;
  name: string;
  email: string;
  phone?: string;
  platformRole?: PlatformRole;
  twoFactor?: boolean;
  /** Quem criou a senha temporária desta pessoa. */
  tempPasswordFrom?: string;
  members?: ExampleMember[];
}

/** Quem cria uma senha temporária vem antes de quem a recebe. */
export const EXAMPLE_PEOPLE: readonly ExamplePerson[] = [
  {
    key: 'ana',
    name: 'Ana Lima',
    email: 'ana.lima@exemplo.com',
    phone: '11984027716',
    members: [
      {
        clinic: 'modelo',
        role: 'OWNER',
        isHolder: true,
        alsoAttends: true,
        joinedDaysAgo: 295,
        accessedHoursAgo: 2,
      },
      {
        clinic: 'jardins',
        role: 'OWNER',
        isHolder: true,
        joinedDaysAgo: 18,
        accessedHoursAgo: 24,
      },
    ],
  },
  {
    key: 'paulo',
    name: 'Paulo Andrade',
    email: 'paulo.andrade@exemplo.com',
    phone: '11992184450',
    members: [
      {
        clinic: 'modelo',
        role: 'OWNER',
        joinedDaysAgo: 290,
        accessedHoursAgo: 3 * 24,
      },
    ],
  },
  {
    key: 'fernanda',
    name: 'Fernanda Lopes',
    email: 'fernanda.lopes@exemplo.com',
    phone: '11976543310',
    members: [
      {
        clinic: 'modelo',
        role: 'RECEPTION',
        joinedDaysAgo: 294,
        accessedHoursAgo: 1,
      },
    ],
  },
  {
    key: 'carla',
    name: 'Carla Souza',
    email: 'carla.souza@exemplo.com',
    members: [
      {
        clinic: 'modelo',
        role: 'PROFESSIONAL',
        joinedDaysAgo: 287,
        accessedHoursAgo: 3,
      },
      {
        clinic: 'jardins',
        role: 'PROFESSIONAL',
        joinedDaysAgo: 12,
        accessedHoursAgo: 6 * 24,
      },
    ],
  },
  {
    key: 'beatriz',
    name: 'Beatriz Melo',
    email: 'beatriz.melo@exemplo.com',
    phone: '11981336021',
    members: [
      {
        clinic: 'modelo',
        role: 'PROFESSIONAL',
        joinedDaysAgo: 120,
        accessedHoursAgo: 14,
      },
    ],
  },
  {
    key: 'marina-torres',
    name: 'Marina Torres',
    email: 'marina.torres@exemplo.com',
    phone: '11985472203',
    members: [
      {
        clinic: 'modelo',
        role: 'PROFESSIONAL',
        joinedDaysAgo: 200,
        accessedHoursAgo: 8 * 24,
        deactivatedDaysAgo: 7,
      },
    ],
  },
  {
    key: 'lucas',
    name: 'Lucas Pereira',
    email: 'lucas.pereira@exemplo.com',
    tempPasswordFrom: 'ana',
    members: [{ clinic: 'modelo', role: 'RECEPTION', joinedDaysAgo: 0 }],
  },
  {
    key: 'marina',
    name: 'Marina Castro',
    email: 'marina.castro@exemplo.com',
    members: [
      { clinic: 'aurora', role: 'OWNER', isHolder: true, joinedDaysAgo: 0 },
    ],
  },
  {
    key: 'renata',
    name: 'Renata Dias',
    email: 'renata.dias@exemplo.com',
    members: [
      {
        ...{ clinic: 'atrasada', role: 'OWNER', isHolder: true },
        ...{ alsoAttends: true, joinedDaysAgo: 160, accessedHoursAgo: 5 },
      },
    ],
  },
  {
    key: 'sofia',
    name: 'Sofia Martins',
    email: 'sofia.martins@exemplo.com',
    members: [
      {
        ...{ clinic: 'leitura', role: 'OWNER', isHolder: true },
        ...{ alsoAttends: true, joinedDaysAgo: 220, accessedHoursAgo: 4 },
      },
    ],
  },
  {
    key: 'diego',
    name: 'Diego Nunes',
    email: 'diego.nunes@exemplo.com',
    members: [
      {
        ...{ clinic: 'leitura', role: 'RECEPTION' },
        ...{ joinedDaysAgo: 210, accessedHoursAgo: 6 },
      },
    ],
  },
  {
    key: 'larissa',
    name: 'Larissa Prado',
    email: 'larissa.prado@exemplo.com',
    members: [
      {
        ...{ clinic: 'leitura', role: 'PROFESSIONAL' },
        ...{ joinedDaysAgo: 200, accessedHoursAgo: 20 },
      },
    ],
  },
  {
    key: 'helena',
    name: 'Helena Rocha',
    email: 'helena.rocha@exemplo.com',
    members: [
      {
        ...{ clinic: 'cancelada', role: 'OWNER', isHolder: true },
        ...{ alsoAttends: true, joinedDaysAgo: 250, accessedHoursAgo: 48 },
      },
    ],
  },
  {
    key: 'vera',
    name: 'Vera Campos',
    email: 'vera.campos@exemplo.com',
    members: [
      {
        ...{ clinic: 'bloqueada', role: 'OWNER', isHolder: true },
        ...{ joinedDaysAgo: 140, accessedHoursAgo: 72 },
      },
    ],
  },
  {
    key: 'bruno',
    name: 'Bruno Teixeira',
    email: 'bruno.teixeira@daskclinic.com.br',
    platformRole: 'SUPER_ADMIN',
  },
  {
    key: 'julia',
    name: 'Júlia Ramos',
    email: 'julia.ramos@daskclinic.com.br',
    platformRole: 'ATTENDANT',
    twoFactor: true,
  },
];

export const clinicId = (key: ClinicKey) => seedId(`clinic:${key}`);
export const EXAMPLE_CLINICS = Object.keys(CLINICS) as ClinicKey[];
export const userId = (key: string) => seedId(`user:${key}`);

export const clinics: SeedPart = {
  name: 'clínicas',
  async run({ tx }) {
    const entries = Object.entries(CLINICS) as [
      ClinicKey,
      (typeof CLINICS)[ClinicKey],
    ][];
    for (const [key, data] of entries) {
      const id = clinicId(key);
      await tx.clinic.upsert({
        where: { id },
        create: { id, ...data },
        update: { ...data, type: null, timezone: 'America/Sao_Paulo' },
      });
    }
    return entries.length;
  },
};

export const accounts: SeedPart = {
  name: 'contas',
  async run({ tx, now }) {
    const passwordHash = await hash(
      EXAMPLE_PASSWORD,
      authConfig().bcryptRounds,
    );
    await clearOwnership(tx);
    for (const person of EXAMPLE_PEOPLE) {
      await savePerson(tx, person, passwordHash, now);
      await saveTwoFactor(tx, person, now);
      // Uma troca de e-mail de antes não vale para a conta restaurada.
      await tx.emailChangeRequest.deleteMany({
        where: { userId: userId(person.key) },
      });
      for (const member of person.members ?? []) {
        await saveMember(tx, person.key, member, now);
      }
    }
    return EXAMPLE_PEOPLE.length;
  },
};

/**
 * Quem recebeu a titularidade num teste a perde antes de ela voltar para o
 * exemplo: o banco aceita um titular por clínica. Os pedidos e o 2FA exigido
 * também recomeçam.
 */
async function clearOwnership(tx: Prisma.TransactionClient): Promise<void> {
  const keys = EXAMPLE_PEOPLE.flatMap(({ members = [] }) =>
    members.map(({ clinic }) => clinicId(clinic)),
  );
  const where = { clinicId: { in: [...new Set(keys)] } };
  await tx.ownershipTransfer.deleteMany({ where });
  await tx.twoFactorRequirement.deleteMany({ where });
  await tx.clinicMember.updateMany({
    where: { ...where, isHolder: true },
    data: { isHolder: false },
  });
}

async function savePerson(
  tx: Prisma.TransactionClient,
  { key, name, email, phone, platformRole, tempPasswordFrom }: ExamplePerson,
  passwordHash: string,
  now: Date,
): Promise<void> {
  const id = userId(key);
  const data = {
    name,
    email,
    phone: phone ?? null,
    theme: 'LIGHT' as const,
    sidebarCollapsed: null,
    teamView: 'CARDS' as const,
    clinicsView: 'CARDS' as const,
    servicesView: 'CARDS' as const,
    patientsView: 'TABLE' as const,
    passwordHash,
    passwordChangedAt: tempPasswordFrom
      ? null
      : new Date(now.getTime() - 38 * DAY_MS),
    platformRole: platformRole ?? null,
    isActive: true,
    emailVerifiedAt: now,
    passwordResetTokenHash: null,
    passwordResetExpiresAt: null,
    passwordLockedAt: null,
    mustChangePassword: Boolean(tempPasswordFrom),
    tempPasswordExpiresAt: tempPasswordFrom
      ? new Date(now.getTime() + TEMP_PASSWORD_MS)
      : null,
    tempPasswordSetById: tempPasswordFrom ? userId(tempPasswordFrom) : null,
    ...{ photoVersion: null, photoMimeType: null, photoSizeBytes: null },
  };
  await tx.user.upsert({
    where: { id },
    create: { id, ...data },
    update: data,
  });
}

async function saveTwoFactor(
  tx: Prisma.TransactionClient,
  { key, twoFactor }: ExamplePerson,
  now: Date,
): Promise<void> {
  const id = userId(key);
  if (!twoFactor) {
    await tx.userTwoFactor.deleteMany({ where: { userId: id } });
    return;
  }
  const data = {
    secretEncrypted: sealTotpSecret(id, EXAMPLE_TOTP_SECRET),
    enabledAt: now,
    lastUsedStep: null,
    recoveryCodeHashes: EXAMPLE_RECOVERY_CODES.map(hashRecoveryCode),
    recoveryCodesGeneratedAt: now,
  };
  await tx.userTwoFactor.upsert({
    where: { userId: id },
    create: { userId: id, ...data },
    update: data,
  });
}

async function saveMember(
  tx: Prisma.TransactionClient,
  personKey: string,
  {
    clinic,
    role,
    isHolder,
    alsoAttends,
    deactivatedDaysAgo,
    joinedDaysAgo,
    accessedHoursAgo,
  }: ExampleMember,
  now: Date,
): Promise<void> {
  const id = seedId(`member:${clinic}:${personKey}`);
  const data = {
    role,
    isHolder: isHolder ?? false,
    alsoAttends: alsoAttends ?? false,
    isActive: deactivatedDaysAgo === undefined,
    deactivatedAt:
      deactivatedDaysAgo === undefined
        ? null
        : new Date(now.getTime() - deactivatedDaysAgo * DAY_MS),
    deactivatedById: deactivatedDaysAgo === undefined ? null : userId('ana'),
    trialNoticeDismissedUntil: null,
    joinedAt: new Date(now.getTime() - joinedDaysAgo * DAY_MS),
    lastAccessAt:
      accessedHoursAgo === undefined
        ? null
        : new Date(now.getTime() - accessedHoursAgo * HOUR_MS),
  };
  await tx.clinicMember.upsert({
    where: { id },
    create: {
      id,
      clinicId: clinicId(clinic),
      userId: userId(personKey),
      ...data,
    },
    update: data,
  });
}

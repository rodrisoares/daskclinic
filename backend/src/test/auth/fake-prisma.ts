/**
 * Um banco de mentira, na memória, com o que o login usa do Prisma. Serve aos
 * testes unitários das regras; o RLS e o SQL de verdade ficam nos testes de
 * integração.
 */
import { randomUUID } from 'node:crypto';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

const isDate = (value: unknown): value is Date => value instanceof Date;
const plain = (value: unknown) => (isDate(value) ? value.getTime() : value);

function matches(row: Row, where: Where): boolean {
  return Object.entries(where).every(([key, wanted]) => {
    if (key === 'OR') return (wanted as Where[]).some((w) => matches(row, w));
    const value = row[key] ?? null;
    if (wanted !== null && typeof wanted === 'object' && !isDate(wanted)) {
      const { not, gt, lt } = wanted as { not?: unknown; gt?: Date; lt?: Date };
      if ('not' in wanted) return value !== (not ?? null);
      if (value === null) return false;
      const n = plain(value) as number;
      return gt ? n > (plain(gt) as number) : n < (plain(lt) as number);
    }
    return plain(value) === plain(wanted);
  });
}

function table(expand: (row: Row) => Row = (row) => row) {
  const rows: Row[] = [];
  const put = (data: Row): Row => {
    const row: Row = { id: randomUUID(), createdAt: new Date(), ...data };
    rows.push(row);
    return row;
  };
  const updateMany = ({ where, data }: { where: Where; data: Row }) => {
    const found = rows.filter((row) => matches(row, where));
    const changes = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );
    for (const row of found) Object.assign(row, changes);
    return Promise.resolve({ count: found.length });
  };
  const find = ({ where = {} }: { where?: Where }) => {
    const row = rows.find((item) => matches(item, where));
    return Promise.resolve(row ? expand({ ...row }) : null);
  };
  return {
    rows,
    put,
    create: ({ data }: { data: Row }) => Promise.resolve(put(data)),
    createMany: ({ data }: { data: Row[] }) => {
      const key = 'email' in data[0] ? 'email' : 'userId';
      const fresh = data.filter(
        (item) => !rows.some((row) => row[key] === item[key]),
      );
      fresh.forEach(put);
      return Promise.resolve({ count: fresh.length });
    },
    findUnique: find,
    findUniqueOrThrow: find,
    findFirst: find,
    findMany: ({ where = {} }: { where?: Where }) =>
      Promise.resolve(rows.filter((row) => matches(row, where))),
    update: updateMany,
    updateMany,
    deleteMany: ({ where }: { where: Where }) => {
      const kept = rows.filter((row) => !matches(row, where));
      const count = rows.length - kept.length;
      rows.splice(0, rows.length, ...kept);
      return Promise.resolve({ count });
    },
  };
}

export function createFakePrisma() {
  const clinic = table();
  const clinicMember = table();
  const userTwoFactor = table();
  const emailLog = table();
  const emailSuppression = table();
  const auditLog = table();
  const platformAuditLog = table();
  const user = table((row) => ({
    ...row,
    twoFactor:
      userTwoFactor.rows.find((item) => item.userId === row.id) ?? null,
    tempPasswordSetBy:
      user.rows.find((item) => item.id === row.tempPasswordSetById) ?? null,
    memberships: clinicMember.rows
      .filter((item) => item.userId === row.id && item.isActive)
      .map((item) => ({
        id: item.id,
        role: item.role,
        isHolder: item.isHolder,
        alsoAttends: item.alsoAttends,
        lastAccessAt: item.lastAccessAt ?? null,
        clinic: clinic.rows.find(({ id }) => id === item.clinicId),
      })),
  }));
  const session = table();
  const findSession = session.findUnique;
  session.findUnique = async (args) => {
    const row = await findSession(args);
    return (
      row && {
        ...row,
        user: await user.findUnique({ where: { id: row.userId } }),
      }
    );
  };

  const fake = {
    clinic,
    clinicMember,
    userTwoFactor,
    emailLog,
    emailSuppression,
    auditLog,
    platformAuditLog,
    user,
    session,
    /** A troca de clínica da auditoria: aqui não há RLS. */
    $queryRaw: () => Promise.resolve([]),
    /** O único SQL cru do login: gastar um código de recuperação. */
    $executeRaw: (_sql: unknown, hash: string, userId: string) => {
      const row = userTwoFactor.rows.find((item) => item.userId === userId);
      const codes = (row?.recoveryCodeHashes ?? []) as string[];
      if (!row || !codes.includes(hash)) return Promise.resolve(0);
      row.recoveryCodeHashes = codes.filter((code) => code !== hash);
      return Promise.resolve(1);
    },
    $transaction: (arg: unknown): Promise<unknown> =>
      typeof arg === 'function'
        ? Promise.resolve((arg as (tx: unknown) => unknown)(fake))
        : Promise.all(arg as unknown[]),
  };
  return fake;
}

export type FakePrisma = ReturnType<typeof createFakePrisma>;

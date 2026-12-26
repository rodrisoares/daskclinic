/**
 * Um banco de mentira, na memória, com o que o login usa do Prisma. Serve aos
 * testes unitários das regras; o RLS e o SQL de verdade ficam nos testes de
 * integração.
 */
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

const isDate = (value: unknown): value is Date => value instanceof Date;
const plain = (value: unknown) => (isDate(value) ? value.getTime() : value);

const n = (value: unknown) => plain(value) as number;
const OPERATORS: Record<string, (value: unknown, operand: unknown) => boolean> =
  {
    gt: (value, operand) => n(value) > n(operand),
    gte: (value, operand) => n(value) >= n(operand),
    lt: (value, operand) => n(value) < n(operand),
    lte: (value, operand) => n(value) <= n(operand),
    in: (value, operand) => (operand as unknown[]).includes(value),
    contains: (value, operand) => (value as string).includes(operand as string),
    startsWith: (value, operand) =>
      (value as string).startsWith(operand as string),
  };

const isRow = (value: unknown): value is Row =>
  value !== null &&
  typeof value === 'object' &&
  !isDate(value) &&
  !Array.isArray(value);

function matches(row: Row, where: Where): boolean {
  return Object.entries(where).every(([key, wanted]) => {
    if (key === 'OR') return (wanted as Where[]).some((w) => matches(row, w));
    if (key === 'AND') return (wanted as Where[]).every((w) => matches(row, w));
    const value = row[key] ?? null;
    if (Array.isArray(value) && isRow(wanted)) {
      const { some, none } = wanted as { some?: Where; none?: Where };
      return (
        (!some || value.some((item) => matches(item as Row, some))) &&
        (!none || !value.some((item) => matches(item as Row, none)))
      );
    }
    // Uma relação de um para um, com o filtro dentro dela.
    if (isRow(value) && isRow(wanted) && !('isNot' in wanted)) {
      return matches(value, wanted);
    }
    if (wanted !== null && typeof wanted === 'object' && !isDate(wanted)) {
      return Object.entries(wanted).every(([operator, operand]) => {
        if (operator === 'not' || operator === 'isNot')
          return value !== (operand ?? null);
        if (value === null) return false;
        return OPERATORS[operator](value, operand);
      });
    }
    return plain(value) === plain(wanted);
  });
}

/** O `normalize_for_search()` do banco, no que os testes usam dele. */
const plainText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** As linhas na ordem pedida, da primeira coluna para a última. */
function sorted(rows: Row[], orderBy: Row | Row[] = []): Row[] {
  const keys = [orderBy].flat().flatMap((item) => Object.entries(item));
  return [...rows].sort((a, b) => {
    for (const [key, direction] of keys) {
      const [x, y] = [n(a[key]), n(b[key])];
      if (x !== y) return x < y === (direction === 'asc') ? -1 : 1;
    }
    return 0;
  });
}

interface Search {
  where?: Where;
  orderBy?: Row | Row[];
  skip?: number;
  take?: number;
}

/** `derive` faz o papel de um gatilho que preenche colunas. */
function table(
  expand: (row: Row) => Row = (row) => row,
  derive: (row: Row) => void = () => undefined,
) {
  const rows: Row[] = [];
  const put = (data: Row): Row => {
    const row: Row = { id: randomUUID(), createdAt: new Date(), ...data };
    derive(row);
    rows.push(row);
    return row;
  };
  const updateMany = ({ where, data }: { where: Where; data: Row }) => {
    const found = rows.filter((row) => matches(row, where));
    const changes = Object.fromEntries(
      Object.entries(data).filter(([, value]) => value !== undefined),
    );
    for (const row of found) derive(Object.assign(row, changes));
    return Promise.resolve({ count: found.length });
  };
  const search = ({ where = {}, orderBy, skip = 0, take }: Search) =>
    sorted(
      rows.filter((row) => matches(row, where)),
      orderBy,
    ).slice(skip, take && skip + take);
  const find = (args: Search) => {
    const row = search(args).at(0);
    return Promise.resolve(row ? expand({ ...row }) : null);
  };
  return {
    rows,
    put,
    create: ({ data }: { data: Row }) => Promise.resolve(put(data)),
    createMany: ({ data }: { data: Row[] }) => {
      // As tabelas com uma linha por e-mail ou por conta pulam a repetida.
      const key = 'email' in data[0] ? 'email' : 'userId';
      const fresh = data.filter(
        (item) => 'kind' in item || !rows.some((row) => row[key] === item[key]),
      );
      fresh.forEach(put);
      return Promise.resolve({ count: fresh.length });
    },
    findUnique: find,
    findUniqueOrThrow: find,
    findFirst: find,
    findMany: (args: Search = {}) =>
      Promise.resolve(search(args).map((row) => ({ ...row }))),
    count: (args: Search) => Promise.resolve(search(args).length),
    groupBy: ({ by: [key], where }: { by: string[]; where: Where }) => {
      const counts = new Map<unknown, number>();
      for (const row of search({ where })) {
        counts.set(row[key], (counts.get(row[key]) ?? 0) + 1);
      }
      return Promise.resolve(
        [...counts].map(([value, _all]) => ({
          [key]: value,
          _count: { _all },
        })),
      );
    },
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

/** Uma tabela com chave única: a linha repetida é pulada. */
function unique(...keys: string[]) {
  const made = table();
  made.createMany = ({ data }) => {
    const fresh = data.filter(
      (item) =>
        !made.rows.some((row) =>
          matches(row, Object.fromEntries(keys.map((key) => [key, item[key]]))),
        ),
    );
    fresh.forEach(made.put);
    return Promise.resolve({ count: fresh.length });
  };
  return made;
}

/** Os valores que o banco preenche sozinho. */
const active = (row: Row) => {
  row.isActive ??= true;
  row.alsoAttends ??= false;
};

export function createFakePrisma() {
  const twoFactorRequirement = table();
  // A clínica vem com a assinatura e com as pessoas dela.
  const clinic: ReturnType<typeof table> = table((row) => ({
    ...{ blockedAt: null, logoFileId: null, storageUsedBytes: 0n },
    ...row,
    subscription: plan(row.id) ?? null,
    members: clinicMember.rows
      .filter(({ clinicId, isHolder }) => clinicId === row.id && isHolder)
      .map(({ userId }) => ({
        user: user.rows.find(({ id }) => id === userId),
      })),
  }));
  const clinicMember = table(undefined, active);
  const userTwoFactor = table();
  const emailLog = table();
  const emailSuppression = table();
  const auditLog = table();
  const platformAuditLog = table();
  const user = table(
    (row) => ({
      ...row,
      twoFactor:
        userTwoFactor.rows.find((item) => item.userId === row.id) ?? null,
      tempPasswordSetBy:
        user.rows.find((item) => item.id === row.tempPasswordSetById) ?? null,
      memberships: clinicMember.rows
        .filter((item) => item.userId === row.id && item.isActive)
        .map((item) => ({
          id: item.id,
          clinicId: item.clinicId,
          role: item.role,
          isHolder: item.isHolder,
          alsoAttends: item.alsoAttends,
          joinedAt: item.joinedAt,
          lastAccessAt: item.lastAccessAt ?? null,
          clinic: {
            blockedAt: null,
            ...clinic.rows.find(({ id }) => id === item.clinicId),
            subscription:
              subscription.rows.find(
                ({ clinicId }) => clinicId === item.clinicId,
              ) ?? null,
            twoFactorRequirements: twoFactorRequirement.rows.filter(
              ({ clinicId }) => clinicId === item.clinicId,
            ),
          },
        })),
    }),
    active,
  );
  // O vínculo com a pessoa, para as consultas da equipe.
  const withPerson = async (row: Row): Promise<Row> => ({
    ...row,
    user: await user.findUnique({ where: { id: row.userId } }),
    deactivatedBy:
      user.rows.find((item) => item.id === row.deactivatedById) ?? null,
  });
  const findMembers = clinicMember.findMany;
  clinicMember.findMany = async ({
    where: { user: person, ...where } = {},
    ...rest
  } = {}) => {
    const rows = await Promise.all(
      (await findMembers({ ...rest, where })).map(withPerson),
    );
    return person
      ? rows.filter((row) => matches(row.user as Row, person as Where))
      : rows;
  };
  clinicMember.findFirst = async (args) =>
    (await clinicMember.findMany(args)).at(0) ?? null;
  clinicMember.count = async (args) =>
    (await clinicMember.findMany(args)).length;
  const session = table();
  const emailChangeRequest = table(undefined, (row) => {
    row.codeHash ??= null;
    row.confirmTokenHash ??= null;
  });
  const findChange = emailChangeRequest.findFirst;
  emailChangeRequest.findFirst = async ({
    where: { user: _user, ...where } = {},
  }) => {
    const row = await findChange({ where });
    return (
      row && {
        ...row,
        user: await user.findUnique({ where: { id: row.userId } }),
        requestedBy:
          user.rows.find((item) => item.id === row.requestedById) ?? null,
        requestedClinic:
          clinic.rows.find((item) => item.id === row.requestedClinicId) ?? null,
      }
    );
  };
  const findSession = session.findUnique;
  const withUser: typeof findSession = async (args) => {
    const row = await findSession(args);
    return (
      row && {
        ...row,
        user: await user.findUnique({ where: { id: row.userId } }),
      }
    );
  };
  session.findUnique = withUser;
  session.findFirst = ({ where: { user: _user, ...where } = {} }) =>
    withUser({ where });
  // O que os gatilhos da tabela gravam.
  const notification = table(undefined, (row) => {
    row.bellAt = row.snoozedUntil ?? row.createdAt;
    row.searchText = plainText(`${String(row.title)} ${String(row.body)}`);
  });

  const priceTable = table();
  const legalDocumentVersion = table();
  const legalAcceptance = table();
  legalDocumentVersion.findUnique = async (args) =>
    (await legalDocumentVersion.findMany(args)).at(0) ?? null;
  // As versões vêm com os aceites delas, e o filtro fica com quem lê.
  const findVersions = legalDocumentVersion.findMany;
  legalDocumentVersion.findMany = async (args) =>
    (await findVersions(args)).map((row) => ({
      ...row,
      acceptances: legalAcceptance.rows.filter(
        ({ versionId }) => versionId === row.id,
      ),
    }));
  // Uma linha por versão, pessoa e clínica.
  legalAcceptance.createMany = ({ data }) => {
    const fresh = data.filter(
      ({ versionId, userId, clinicId }) =>
        !legalAcceptance.rows.some((row) =>
          matches(row, { versionId, userId, clinicId }),
        ),
    );
    fresh.forEach(legalAcceptance.put);
    return Promise.resolve({ count: fresh.length });
  };

  const subscription = table((row) => ({
    ...row,
    priceTable: priceTable.rows.find((item) => item.id === row.priceTableId),
  }));

  // Uma linha por clínica e papel, e a lista vem com quem ligou.
  twoFactorRequirement.createMany = ({ data }) => {
    const fresh = data.filter(
      ({ clinicId, role }) =>
        !twoFactorRequirement.rows.some((row) =>
          matches(row, { clinicId, role }),
        ),
    );
    fresh.forEach(twoFactorRequirement.put);
    return Promise.resolve({ count: fresh.length });
  };
  twoFactorRequirement.findMany = ({ where = {} } = {}) =>
    Promise.resolve(
      twoFactorRequirement.rows
        .filter((row) => matches(row, where))
        .map((row) => ({
          ...row,
          requiredBy: user.rows.find((item) => item.id === row.requiredById),
        })),
    );

  const clinicInvite = table(
    (row) => ({
      ...row,
      clinic: clinic.rows.find(({ id }) => id === row.clinicId),
      invitedBy: user.rows.find(({ id }) => id === row.invitedById),
    }),
    (row) => {
      row.status ??= 'PENDING';
      row.sendCount ??= 1;
      row.becomesHolder ??= false;
      row.newInviteRequestedAt ??= null;
    },
  );
  const seatChange = table();
  const personOf = (id: unknown) =>
    user.rows.find((item) => item.id === id) ?? null;

  // As telas da plataforma leem a clínica inteira, com tudo o que é dela.
  const priceChange = unique('clinicId', 'priceTableId');
  const plan = (clinicId: unknown) => {
    const row = subscription.rows.find((item) => item.clinicId === clinicId);
    return (
      row && {
        ...row,
        priceTable: priceTable.rows.find(({ id }) => id === row.priceTableId),
      }
    );
  };
  const findChanges = priceChange.findMany;
  priceChange.findMany = async ({ where = {}, orderBy, take } = {}) =>
    (await findChanges({ orderBy }))
      .map((row) => ({
        ...row,
        priceTable: priceTable.rows.find(({ id }) => id === row.priceTableId),
        clinic: {
          ...clinic.rows.find(({ id }) => id === row.clinicId),
          subscription: plan(row.clinicId) ?? null,
        },
      }))
      .filter((row) => matches(row, where))
      .slice(0, take);
  const wholeClinic = async (row: Row): Promise<Row> => {
    const mine = <T extends Row>(rows: T[]) =>
      rows.filter(({ clinicId }) => clinicId === row.id);
    return {
      ...{ type: null, blockedAt: null, blockedKind: null },
      ...{ blockedReason: null, createdById: null },
      ...row,
      subscription: plan(row.id) ?? null,
      blockedBy: personOf(row.blockedById),
      createdBy: personOf(row.createdById),
      members: await Promise.all(
        mine(clinicMember.rows).map(async (item) => ({
          ...{ lastAccessAt: null, deactivatedAt: null, ...item },
          user: {
            ...(await user.findUnique({ where: { id: item.userId } })),
            emailChanges: emailChangeRequest.rows.filter(
              (change) =>
                change.userId === item.userId &&
                !change.confirmedAt &&
                !change.canceledAt &&
                change.confirmTokenHash,
            ),
          },
        })),
      ),
      invites: mine(clinicInvite.rows),
      seatChanges: mine(seatChange.rows)
        .map((item) => ({ ...item, changedBy: personOf(item.changedById) }))
        .reverse(),
      priceChanges: (
        await priceChange.findMany({ where: { clinicId: row.id } })
      ).filter((item) => !item.appliedAt && !item.canceledAt),
    };
  };
  clinic.findMany = async ({ where = {} } = {}) =>
    (await Promise.all(clinic.rows.map(wholeClinic))).filter((row) =>
      matches(row, where),
    );
  const findClinic = clinic.findUnique;
  clinic.findUnique = async (args) => {
    const row = await findClinic(args);
    return row && 'include' in args
      ? wholeClinic({ ...row, subscription: undefined })
      : row;
  };

  // O acesso de suporte vem com quem entrou, a clínica e quem foi visto.
  const supportAccessView = table(undefined, (row) => {
    row.endedAt ??= null;
    row.wasUnlocked ??= false;
  });
  const wholeAccess = (row: Row): Row => ({
    ...row,
    platformUser: personOf(row.platformUserId),
    clinic: clinic.rows.find(({ id }) => id === row.clinicId),
    views: supportAccessView.rows
      .filter(({ supportAccessId }) => supportAccessId === row.id)
      .map((view) => ({ ...view, user: personOf(view.userId) })),
    sessions: session.rows.filter(
      (item) => item.supportAccessId === row.id && !item.revokedAt,
    ),
  });
  const supportAccess = table(wholeAccess, (row) => {
    row.endedAt ??= null;
    row.endedReason ??= null;
    row.writeUnlockedUntil ??= null;
  });
  const findAccesses = supportAccess.findMany;
  supportAccess.findMany = async (args) =>
    (await findAccesses(args)).map(wholeAccess);

  // Quem atende: o perfil com o vínculo e a grade, e o que a pessoa realiza.
  const workSchedule = unique(
    ...['clinicId', 'professionalId', 'weekday', 'opensAt'],
  );
  const wholeProfile = (row: Row): Row => ({
    ...row,
    member: {
      ...clinicMember.rows.find(({ id }) => id === row.memberId),
      user: personOf(
        clinicMember.rows.find(({ id }) => id === row.memberId)?.userId,
      ),
    },
    schedules: workSchedule.rows.filter(
      ({ professionalId }) => professionalId === row.id,
    ),
  });
  const professionalProfile = table(wholeProfile, (row) => {
    row.isActive ??= true;
    row.showOnline ??= false;
    row.specialty ??= null;
    row.council ??= null;
    row.photoFileId ??= null;
  });
  const findProfiles = professionalProfile.findMany;
  professionalProfile.findMany = async (args) =>
    (await findProfiles(args)).map(wholeProfile);
  professionalProfile.findFirst = ({ where = {} }) =>
    Promise.resolve(
      professionalProfile.rows
        .map(wholeProfile)
        .find((row) => matches(row, where)) ?? null,
    );
  const service = table(
    (row) => ({
      ...row,
      protocolUpdatedBy: personOf(row.protocolUpdatedById),
    }),
    (row) => {
      row.isActive ??= true;
      row.deactivatedAt ??= null;
      row.protocolUpdatedAt ??= null;
      if (row.protocolSteps === Prisma.DbNull) row.protocolSteps = null;
    },
  );
  const wholeLink = (row: Row): Row => ({
    ...row,
    protocolUpdatedBy: personOf(row.protocolUpdatedById),
    service: service.rows.find(({ id }) => id === row.serviceId),
    professional: wholeProfile(
      professionalProfile.rows.find(
        ({ id }) => id === row.professionalId,
      ) as Row,
    ),
  });
  const professionalService = table(wholeLink, (row) => {
    row.isActive ??= true;
    row.priceCents ??= null;
    row.durationMinutes ??= null;
    row.protocolUpdatedAt ??= null;
    for (const key of ['protocolSteps', 'protocolSeenSteps']) {
      if (row[key] === Prisma.DbNull) row[key] = null;
    }
  });
  professionalService.createMany = ({ data }) => {
    data.forEach(professionalService.put);
    return Promise.resolve({ count: data.length });
  };
  professionalService.findMany = ({ where = {} } = {}) =>
    Promise.resolve(
      professionalService.rows
        .map(wholeLink)
        .filter((row) => matches(row, where)),
    );

  // O cadastro de um paciente vem com as ligações dele.
  const patientTag = unique('clinicId', 'name');
  const patientTagAssignment = unique('patientId', 'tagId');
  const patientGuardian = table(undefined, (row) => {
    row.endedAt ??= null;
  });
  const patientOf = (id: unknown) =>
    patient.rows.find((row) => row.id === id) ?? null;
  const patient: ReturnType<typeof table> = table(
    (row) => ({
      ...row,
      referredBy: patientOf(row.referredByPatientId),
      noPromotionsBy: personOf(row.noPromotionsById),
      notesEditedBy: personOf(row.notesEditedById),
      createdBy: personOf(row.createdById),
      tags: patientTagAssignment.rows
        .filter(({ patientId }) => patientId === row.id)
        .map(({ tagId }) => ({
          tag: patientTag.rows.find(({ id }) => id === tagId),
        })),
      guardians: patientGuardian.rows.filter(
        ({ patientId, endedAt }) => patientId === row.id && !endedAt,
      ),
      wards: patientGuardian.rows
        .filter(
          ({ guardianPatientId, endedAt }) =>
            guardianPatientId === row.id && !endedAt,
        )
        .map(({ patientId }) => ({ patient: patientOf(patientId) }))
        .filter((ward) => ward.patient?.isActive),
    }),
    (row) => {
      row.isActive ??= true;
      row.noPromotionsAt ??= null;
      row.noPromotionsVia ??= null;
      row.notesEditedAt ??= null;
      row.searchName = plainText(String(row.name));
    },
  );
  const patients = patient.findMany;
  patient.findMany = async (args) =>
    Promise.all(
      (await patients(args)).map(
        async ({ id }) => (await patient.findUnique({ where: { id } })) as Row,
      ),
    );

  const fake = {
    patient,
    patientGuardian,
    patientTag,
    patientTagAssignment,
    professionalProfile,
    professionalService,
    workSchedule,
    supportAccess,
    supportAccessView,
    pendingSignup: table(),
    priceTable,
    subscription,
    clinicInvite,
    seatChange,
    clinicSettings: table(undefined, (row) => {
      row.arrivalAlertMinutes ??= 15;
    }),
    businessHours: unique('clinicId', 'weekday', 'opensAt'),
    nationalHoliday: table(),
    clinicClosure: table(undefined, (row) => {
      row.isClosed ??= true;
      row.nationalHolidayId ??= null;
      row.scope ??= null;
    }),
    serviceCategory: unique('clinicId', 'sortOrder'),
    service,
    clinicSlugChange: table(),
    storedFile: table(),
    priceChange,
    subscriptionNotice: unique('clinicId', 'kind', 'reference'),
    cronExecution: unique('name', 'scheduledFor'),
    rateLimitHit: table(),
    cspViolation: table(),
    ownershipTransfer: table(undefined, (row) => {
      row.status ??= 'PENDING';
    }),
    twoFactorRequirement,
    legalDocumentVersion,
    legalAcceptance,
    clinic,
    clinicMember,
    userTwoFactor,
    emailLog,
    emailSuppression,
    auditLog,
    platformAuditLog,
    user,
    session,
    emailChangeRequest,
    notification,
    /**
     * A troca de clínica da auditoria: aqui não há RLS. O único SQL com
     * resposta é o que normaliza os nomes.
     */
    $queryRaw: (sql?: readonly string[], names?: unknown): Promise<unknown[]> =>
      Promise.resolve(
        sql?.join().includes('normalize_for_search')
          ? (names as string[]).map((name) => ({ key: plainText(name) }))
          : [],
      ),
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

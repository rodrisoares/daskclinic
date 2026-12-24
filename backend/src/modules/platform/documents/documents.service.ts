import { Injectable } from '@nestjs/common';
import type { ClinicRole, LegalDocumentKind, Prisma } from '@prisma/client';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import {
  DEFAULT_TIME_ZONE,
  localDate,
  startOfDay,
} from '../../../common/utils/zoned-time';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import type { ChangeItem } from '../../legal/legal-documents';
import { dayAfter } from '../../prices/price-changes.service';
import {
  type Situation,
  SITUATION_SELECT,
  situationOf,
} from '../../subscription/situation';
import { isUniqueViolation } from '../../team/team.service';
import {
  acceptedAt,
  isAcceptedKind,
  mustAccept,
  VERSION_ACCEPTANCES,
  type VersionAcceptances,
  versionsInForce,
} from './acceptances';
import type { SaveVersionDto } from './documents.dto';

/** Na ordem da tela. A do link é das pacientes, e ninguém da clínica aceita. */
const KINDS = [
  'TERMS_OF_USE',
  'PRIVACY_POLICY',
  'DATA_PROCESSING_AGREEMENT',
  'LINK_PRIVACY_POLICY',
] as const satisfies readonly LegalDocumentKind[];

export interface DocumentVersionView {
  id: string;
  version: number;
  effectiveAt: Date;
  status: 'SCHEDULED' | 'IN_FORCE' | 'REPLACED';
  changeSummary: string;
  changeItems: ChangeItem[];
  isProvisional: boolean;
  createdAt: Date;
  createdByName: string | null;
  updatedAt: Date | null;
  updatedByName: string | null;
  acceptedPeople: number;
  acceptedClinics: number;
}

export interface DocumentTotals {
  people: number;
  acceptedPeople: number;
  clinics: number;
  completeClinics: number;
  partialClinics: number;
  emptyClinics: number;
}

export interface DocumentView {
  kind: LegalDocumentKind;
  /** A mais nova primeiro. */
  versions: DocumentVersionView[];
  /** Sobre a versão em vigor. */
  totals: DocumentTotals | null;
}

export interface DocumentTextView extends DocumentVersionView {
  kind: LegalDocumentKind;
  body: string;
  /** O texto da versão anterior, para comparar. */
  previousBody: string | null;
}

export interface AcceptancesView {
  clinics: {
    id: string;
    name: string;
    holderName: string | null;
    situation: Situation;
    accepted: number;
    total: number;
    people: {
      userId: string;
      name: string;
      role: ClinicRole;
      isHolder: boolean;
      acceptedAt: Date | null;
      lastAccessAt: Date | null;
    }[];
  }[];
}

const VERSION = {
  select: {
    ...VERSION_ACCEPTANCES.select,
    changeSummary: true,
    changeItems: true,
    isProvisional: true,
    createdAt: true,
    updatedAt: true,
    createdBy: { select: { name: true } },
    updatedBy: { select: { name: true } },
  },
} as const satisfies Prisma.LegalDocumentVersionDefaultArgs;
type VersionRow = Prisma.LegalDocumentVersionGetPayload<typeof VERSION>;

/** Os documentos legais, para o super admin. */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<DocumentView[]> {
    const now = new Date();
    const [versions, clinics] = await Promise.all([
      this.prisma.legalDocumentVersion.findMany({
        orderBy: { version: 'desc' },
        ...VERSION,
      }),
      this.clinics(),
    ]);
    const inForce = versionsInForce(versions, now);
    return KINDS.map((kind) => {
      const current = inForce.get(kind);
      return {
        kind,
        versions: versions
          .filter((item) => item.kind === kind)
          .map((item) => versionView(item, current, now)),
        totals:
          current && isAcceptedKind(kind)
            ? totalsOf(acceptancesOf(current, clinics, now))
            : null,
      };
    });
  }

  async text(id: string): Promise<DocumentTextView> {
    const now = new Date();
    const row = await this.prisma.legalDocumentVersion.findUnique({
      where: { id },
      select: { ...VERSION.select, body: true },
    });
    if (!row) throw notFound();
    const { kind, version, body } = row;
    const [siblings, previous] = await Promise.all([
      this.prisma.legalDocumentVersion.findMany({
        where: { kind },
        select: { id: true, kind: true, version: true, effectiveAt: true },
      }),
      this.prisma.legalDocumentVersion.findFirst({
        where: { kind, version: { lt: version } },
        orderBy: { version: 'desc' },
        select: { body: true },
      }),
    ]);
    return {
      ...versionView(row, versionsInForce(siblings, now).get(kind), now),
      kind,
      body,
      previousBody: previous?.body ?? null,
    };
  }

  /** Quem já aceitou a versão em vigor, clínica por clínica. */
  async acceptances(kind: LegalDocumentKind): Promise<AcceptancesView> {
    if (!isAcceptedKind(kind)) return { clinics: [] };
    const now = new Date();
    const [versions, clinics] = await Promise.all([
      this.prisma.legalDocumentVersion.findMany({
        where: { kind },
        ...VERSION_ACCEPTANCES,
      }),
      this.clinics(),
    ]);
    const current = versionsInForce(versions, now).get(kind);
    return { clinics: current ? acceptancesOf(current, clinics, now) : [] };
  }

  async publish(
    auth: AuthSession,
    kind: LegalDocumentKind,
    { effectiveOn, ...content }: SaveVersionDto,
    client: ClientInfo,
  ): Promise<void> {
    const now = new Date();
    const effectiveAt = startDate(effectiveOn, now);
    try {
      await this.prisma.$transaction(async (tx) => {
        const last = await tx.legalDocumentVersion.findFirst({
          where: { kind },
          orderBy: { version: 'desc' },
          select: { version: true, effectiveAt: true },
        });
        if (last && last.effectiveAt > now) {
          throw conflict(
            'Este documento já tem uma versão agendada. Edite a que está agendada.',
          );
        }
        const version = (last?.version ?? 0) + 1;
        const { id } = await tx.legalDocumentVersion.create({
          data: {
            ...contentData(content),
            ...{ kind, version, effectiveAt },
            createdById: auth.user.id,
          },
          select: { id: true },
        });
        await this.audit.record(
          tx,
          { clinicIds: [], platform: true },
          {
            action: 'legal.version_published',
            actorId: auth.user.id,
            entity: { type: 'LegalDocumentVersion', id },
            details: { kind, version, effectiveOn },
            client,
          },
        );
      });
    } catch (err: unknown) {
      if (!isUniqueViolation(err)) throw err;
      throw conflict(
        'Outra versão deste documento foi criada agora. Confira e tente de novo.',
      );
    }
  }

  /** Só até a véspera: depois que vale, alguém pode já ter aceitado. */
  async update(
    auth: AuthSession,
    id: string,
    { effectiveOn, ...content }: SaveVersionDto,
    client: ClientInfo,
  ): Promise<void> {
    const now = new Date();
    const before = await this.prisma.legalDocumentVersion.findUnique({
      where: { id },
    });
    if (!before) throw notFound();
    if (before.effectiveAt <= now) throw alreadyInForce();
    const after = { ...content, effectiveOn };
    const changes = changedFields(
      {
        changeSummary: before.changeSummary,
        changeItems: before.changeItems,
        body: before.body,
        isProvisional: before.isProvisional,
        effectiveOn: localDate(before.effectiveAt, DEFAULT_TIME_ZONE),
      },
      after,
    );
    if (Object.keys(changes).length === 0) return;
    const effectiveAt = startDate(effectiveOn, now);
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.legalDocumentVersion.updateMany({
        where: { id, effectiveAt: { gt: now } },
        data: {
          ...contentData(content),
          effectiveAt,
          updatedAt: now,
          updatedById: auth.user.id,
        },
      });
      if (count === 0) throw alreadyInForce();
      const { kind, version } = before;
      await this.audit.record(
        tx,
        { clinicIds: [], platform: true },
        {
          action: 'legal.version_updated',
          actorId: auth.user.id,
          entity: { type: 'LegalDocumentVersion', id },
          details: { kind, version },
          client,
          onPlatform: { changes },
        },
      );
    });
  }

  /** As que têm titular, menos as canceladas e a de demonstração. */
  private clinics() {
    return this.prisma.clinic.findMany({
      where: {
        members: { some: { isHolder: true } },
        subscription: { status: { not: 'CANCELED' } },
      },
      orderBy: { name: 'asc' },
      select: {
        ...SITUATION_SELECT,
        id: true,
        name: true,
        members: {
          where: { isActive: true },
          orderBy: { joinedAt: 'asc' },
          select: {
            userId: true,
            role: true,
            isHolder: true,
            lastAccessAt: true,
            user: { select: { name: true } },
          },
        },
      },
    });
  }
}

type ClinicRow = Awaited<ReturnType<DocumentsService['clinics']>>[number];

function acceptancesOf(
  version: VersionAcceptances,
  clinics: readonly ClinicRow[],
  now: Date,
): AcceptancesView['clinics'] {
  return clinics.map((clinic) => {
    const people = clinic.members
      .filter((item) => mustAccept(version.kind, item))
      .map(({ userId, role, isHolder, lastAccessAt, user }) => ({
        ...{ userId, name: user.name, role, isHolder, lastAccessAt },
        acceptedAt: acceptedAt(version, { userId, clinicId: clinic.id }),
      }));
    return {
      id: clinic.id,
      name: clinic.name,
      holderName:
        clinic.members.find(({ isHolder }) => isHolder)?.user.name ?? null,
      situation: situationOf(clinic, now),
      accepted: people.filter((item) => item.acceptedAt).length,
      total: people.length,
      people,
    };
  });
}

/** Quem está em duas clínicas conta uma vez só entre as pessoas. */
export function totalsOf(clinics: AcceptancesView['clinics']): DocumentTotals {
  const everyone = clinics.flatMap(({ people }) => people);
  const count = (list: { userId: string }[]) =>
    new Set(list.map(({ userId }) => userId)).size;
  const pending = new Set(
    everyone.filter((item) => !item.acceptedAt).map(({ userId }) => userId),
  );
  const isComplete = ({ accepted, total }: (typeof clinics)[number]) =>
    accepted === total;
  return {
    people: count(everyone),
    acceptedPeople: count(everyone.filter((item) => !pending.has(item.userId))),
    clinics: clinics.length,
    completeClinics: clinics.filter(isComplete).length,
    partialClinics: clinics.filter(
      (item) => item.accepted > 0 && !isComplete(item),
    ).length,
    emptyClinics: clinics.filter(
      (item) => item.accepted === 0 && !isComplete(item),
    ).length,
  };
}

function versionView(
  row: VersionRow,
  current: { id: string } | undefined,
  now: Date,
): DocumentVersionView {
  const count = (key: 'userId' | 'clinicId') =>
    new Set(row.acceptances.map((item) => item[key])).size;
  const status = row.effectiveAt > now ? 'SCHEDULED' : 'REPLACED';
  return {
    id: row.id,
    version: row.version,
    effectiveAt: row.effectiveAt,
    status: row.id === current?.id ? 'IN_FORCE' : status,
    changeSummary: row.changeSummary,
    changeItems: row.changeItems as unknown as ChangeItem[],
    isProvisional: row.isProvisional,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
    updatedAt: row.updatedAt,
    updatedByName: row.updatedBy?.name ?? null,
    acceptedPeople: count('userId'),
    acceptedClinics: count('clinicId'),
  };
}

type Content = Omit<SaveVersionDto, 'effectiveOn'>;

const contentData = ({ changeItems, ...content }: Content) => ({
  ...content,
  changeItems: changeItems.map(({ title, text }) => ({ title, text })),
});

/** Só o que mudou, com o antes e o depois. */
export function changedFields(
  before: Record<keyof SaveVersionDto, unknown>,
  after: SaveVersionDto,
): Prisma.InputJsonObject {
  const plain = (value: unknown) =>
    Array.isArray(value)
      ? (value as ChangeItem[]).map(({ title, text }) => ({ title, text }))
      : value;
  const keys = Object.keys(before) as (keyof SaveVersionDto)[];
  return Object.fromEntries(
    keys
      .map((key) => [key, plain(before[key]), plain(after[key])] as const)
      .filter(([, from, to]) => JSON.stringify(from) !== JSON.stringify(to))
      .map(([key, from, to]) => [key, { from, to }]),
  ) as Prisma.InputJsonObject;
}

/** A partir de amanhã, à 0h de Brasília. */
function startDate(day: string, now: Date): Date {
  const date = startOfDay(day, DEFAULT_TIME_ZONE);
  if (date && date >= dayAfter(now, 1)) return date;
  throw new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: 'Escolha uma data a partir de amanhã.',
  });
}

const conflict = (message: string) =>
  new DomainException({ code: ErrorCode.CONFLICT, message });
const alreadyInForce = () =>
  conflict('Esta versão já está valendo e não pode mais ser editada.');
const notFound = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Esta versão não foi encontrada.',
  });

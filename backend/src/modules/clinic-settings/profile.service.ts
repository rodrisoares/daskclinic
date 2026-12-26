import { Injectable } from '@nestjs/common';
import type { ClinicDocumentType, ClinicType, Prisma } from '@prisma/client';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { fieldError } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { activeMembership } from '../team/team-access';
import { isUniqueViolation } from '../team/team.service';
import { auditedDocument, isDocument } from './clinic-document';
import type { UpdateClinicProfileDto } from './clinic-settings.dto';
import { lockClinic } from './lock-clinic';
import {
  isNewSlug,
  isSlugTaken,
  SLUG_MESSAGE,
  SLUG_RESERVED_MS,
  slugChangeLimit,
  slugChanges,
  type SlugChanges,
  slugTaken,
} from './slug-rules';

const FIELDS = {
  ...{ name: true, type: true, documentType: true, document: true },
  ...{ brandColor: true, phone: true, postalCode: true, street: true },
  ...{ number: true, complement: true, district: true, city: true },
  ...{ state: true, timezone: true, slug: true, instagram: true },
} as const;
type Field = keyof typeof FIELDS;
const FIELD_NAMES = Object.keys(FIELDS) as Field[];

type ClinicFields = Prisma.ClinicGetPayload<{ select: typeof FIELDS }>;

export interface ClinicProfileView {
  name: string;
  type: ClinicType | null;
  documentType: ClinicDocumentType | null;
  /** Sem máscara, como o telefone e o CEP. */
  document: string | null;
  brandColor: string;
  phone: string | null;
  postalCode: string | null;
  street: string | null;
  number: string | null;
  complement: string | null;
  district: string | null;
  city: string | null;
  state: string | null;
  /** Sem o `@`. */
  instagram: string | null;
  timezone: string;
  slug: string;
  slugChange: SlugChanges;
  logo: { version: string } | null;
}

export type SlugStatus = 'CURRENT' | 'FREE' | 'TAKEN';

/** Os dados da clínica: o que aparece no link, nos recibos e nos PDFs. */
@Injectable()
export class ClinicProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async view(auth: AuthSession): Promise<ClinicProfileView> {
    const clinicId = activeMembership(auth).clinic.id;
    return runAsClinic(clinicId, async () => {
      const { logoFileId, ...clinic } =
        await this.prisma.clinic.findUniqueOrThrow({
          where: { id: clinicId },
          select: { ...FIELDS, logoFileId: true },
        });
      return {
        ...pick(clinic),
        slugChange: await this.prisma.$transaction((tx) =>
          slugChanges(tx, clinicId),
        ),
        logo: logoFileId ? { version: logoFileId } : null,
      };
    });
  }

  async update(
    auth: AuthSession,
    body: UpdateClinicProfileDto,
    client: ClientInfo,
  ): Promise<ClinicProfileView> {
    const clinicId = activeMembership(auth).clinic.id;
    try {
      await runAsClinic(clinicId, () =>
        this.prisma.$transaction((tx) =>
          this.save(tx, auth, clinicId, body, client),
        ),
      );
    } catch (err: unknown) {
      // Uma clínica nova pegou o nome neste instante.
      if (isUniqueViolation(err)) throw slugTaken();
      throw err;
    }
    return this.view(auth);
  }

  async checkSlug(auth: AuthSession, slug: string): Promise<SlugStatus> {
    const { id, slug: current } = activeMembership(auth).clinic;
    if (slug === current) return 'CURRENT';
    if (!isNewSlug(slug)) throw fieldError('slug', SLUG_MESSAGE);
    const taken = await runAsSystem(() =>
      this.prisma.$transaction((tx) => isSlugTaken(tx, slug, id)),
    );
    return taken ? 'TAKEN' : 'FREE';
  }

  private async save(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    clinicId: string,
    body: UpdateClinicProfileDto,
    client: ClientInfo,
  ): Promise<void> {
    await lockClinic(tx, clinicId);
    const current = pick(
      await tx.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: FIELDS,
      }),
    );
    const data = Object.fromEntries(
      FIELD_NAMES.filter(
        (field) => body[field] !== undefined && body[field] !== current[field],
      ).map((field) => [field, body[field]]),
    ) as Partial<ClinicFields>;
    assertDocument(body, data);
    if (Object.keys(data).length === 0) return;
    if (data.slug) {
      await this.changeSlug(tx, auth, clinicId, current.slug, data.slug);
    }
    await tx.clinic.updateMany({ where: { id: clinicId }, data });
    await this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        action: 'clinic.profile_changed',
        actorId: auth.user.id,
        entity: { type: 'Clinic', id: clinicId },
        details: { fields: Object.keys(data) },
        changes: changesOf(current, data),
        client,
      },
    );
  }

  private async changeSlug(
    tx: Prisma.TransactionClient,
    auth: AuthSession,
    clinicId: string,
    from: string,
    to: string,
  ): Promise<void> {
    if (!isNewSlug(to)) throw fieldError('slug', SLUG_MESSAGE);
    const { left, nextAt } = await slugChanges(tx, clinicId);
    if (left === 0) throw slugChangeLimit(nextAt);
    // Duas clínicas atrás do mesmo nome passam uma por vez.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('clinic-slug', 0))::text`;
    // Só o sistema vê os nomes das outras. A auditoria devolve o contexto.
    await tx.$queryRaw`SELECT set_config('app.platform_role', 'SYSTEM', true)`;
    if (await isSlugTaken(tx, to, clinicId)) throw slugTaken();
    await tx.clinicSlugChange.create({
      data: {
        ...{ clinicId, fromSlug: from, toSlug: to },
        reservedUntil: new Date(Date.now() + SLUG_RESERVED_MS),
        changedById: auth.support?.staff.id ?? auth.user.id,
      },
      select: { id: true },
    });
  }
}

const pick = (clinic: ClinicFields): ClinicFields =>
  Object.fromEntries(
    FIELD_NAMES.map((field) => [field, clinic[field] ?? null]),
  ) as ClinicFields;

/**
 * O tipo e o número vêm juntos. O documento que já estava gravado passa sem
 * conferir de novo.
 */
function assertDocument(
  { documentType, document }: UpdateClinicProfileDto,
  changed: Partial<ClinicFields>,
): void {
  if (documentType === undefined && document === undefined) return;
  if (!documentType !== !document || documentType === undefined) {
    throw fieldError('document', 'Informe o tipo e o número do documento.');
  }
  const isNew = 'documentType' in changed || 'document' in changed;
  if (!isNew || !documentType || !document) return;
  if (!isDocument(documentType, document)) {
    throw fieldError('document', `${documentType} inválido. Confira o número.`);
  }
}

function changesOf(
  before: ClinicFields,
  data: Partial<ClinicFields>,
): Prisma.InputJsonObject {
  const after = { ...before, ...data };
  return Object.fromEntries(
    (Object.keys(data) as Field[]).map((field) => {
      const shown = (clinic: ClinicFields) =>
        field === 'document'
          ? auditedDocument(clinic.documentType, clinic.document)
          : clinic[field];
      return [field, { from: shown(before), to: shown(after) }];
    }),
  );
}

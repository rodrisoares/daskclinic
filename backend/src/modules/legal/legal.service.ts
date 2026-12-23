import { Injectable } from '@nestjs/common';
import type { LegalDocumentKind, Prisma } from '@prisma/client';
import { runAsClinic, runAsSystem } from '../../common/context/request-context';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  ACCEPTED_KINDS,
  type AcceptedKind,
  type ChangeItem,
  isAccepted,
  type LegalReader,
  type PendingVersion,
  pendingVersions,
  PUBLIC_DOCUMENTS,
  type VersionRow,
} from './legal-documents';

/** A versão de um documento e quando ela começou a valer. */
interface VersionView {
  version: number;
  effectiveAt: Date;
}

/** Um documento que a pessoa precisa aceitar. */
export interface PendingDocumentView extends VersionView {
  versionId: string;
  kind: AcceptedKind;
  changeSummary: string;
  changeItems: ChangeItem[];
  replaces: VersionView | null;
  /** As versões que ela já aceitou. Vazia no primeiro aceite. */
  accepted: VersionView[];
}

export interface PublicDocumentView extends VersionView {
  kind: AcceptedKind;
  body: string;
  isProvisional: boolean;
}

const versionView = ({ version, effectiveAt }: VersionRow): VersionView => ({
  version,
  effectiveAt,
});

/** Os documentos da DaskClinic: o texto em vigor e o aceite de cada pessoa. */
@Injectable()
export class LegalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** O texto que vale agora. */
  async published(slug: string): Promise<PublicDocumentView> {
    const kind = PUBLIC_DOCUMENTS.get(slug);
    const row =
      kind &&
      (await this.prisma.legalDocumentVersion.findFirst({
        where: { kind, effectiveAt: { lte: new Date() } },
        orderBy: { version: 'desc' },
        select: {
          version: true,
          effectiveAt: true,
          body: true,
          isProvisional: true,
        },
      }));
    if (!row) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Este texto ainda não foi publicado.',
      });
    }
    return { kind, ...row };
  }

  /** As versões que valem agora, uma de cada documento, para o cadastro. */
  async inForce(
    kinds: readonly AcceptedKind[] = ACCEPTED_KINDS,
  ): Promise<{ id: string }[]> {
    const rows = await this.prisma.legalDocumentVersion.findMany({
      where: {
        kind: { in: [...kinds] },
        effectiveAt: { lte: new Date() },
      },
      orderBy: { version: 'desc' },
      select: { id: true, kind: true },
    });
    const current = kinds
      .map((kind) => rows.find((row) => row.kind === kind))
      .filter((row) => row !== undefined);
    if (current.length < kinds.length) {
      throw new DomainException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'O cadastro não está disponível no momento.',
      });
    }
    return current.map(({ id }) => ({ id }));
  }

  /** Recusa um aceite que não seja o das versões de agora, todas elas. */
  async assertInForce(
    accepted: readonly string[],
    kinds?: readonly AcceptedKind[],
  ): Promise<void> {
    const versions = await this.inForce(kinds);
    const sent = new Set(accepted);
    if (
      sent.size === versions.length &&
      versions.every(({ id }) => sent.has(id))
    ) {
      return;
    }
    throw new DomainException({
      code: ErrorCode.LEGAL_VERSION_OUTDATED,
      message:
        'Um dos documentos foi atualizado. Leia a versão atual antes de aceitar.',
    });
  }

  /**
   * Os aceites de quem entra numa clínica, na transação que cria o vínculo.
   * Uma versão já aceita nela não é gravada outra vez.
   */
  async recordEntry(
    tx: Prisma.TransactionClient,
    { userId, clinicId }: { userId: string; clinicId: string },
    versions: { id: string; kind: LegalDocumentKind; version: number }[],
    client: { ip: string; userAgent: string },
    acceptedAt = new Date(),
  ): Promise<void> {
    await tx.legalAcceptance.createMany({
      data: versions.map(({ id }) => ({
        versionId: id,
        userId,
        clinicId,
        acceptedAt,
        ip: client.ip.slice(0, 64),
        userAgent: client.userAgent.slice(0, 400),
      })),
      skipDuplicates: true,
    });
    for (const { id, kind, version } of versions) {
      await this.audit.record(
        tx,
        { clinicIds: [clinicId], platform: false },
        {
          action: 'legal.accepted',
          actorId: userId,
          entity: { type: 'LegalDocumentVersion', id },
          details: { document: kind, version },
          client,
        },
      );
    }
  }

  /** O documento e o número de cada versão. */
  versions(
    ids: string[],
  ): Promise<{ id: string; kind: LegalDocumentKind; version: number }[]> {
    return this.prisma.legalDocumentVersion.findMany({
      where: { id: { in: ids } },
      select: { id: true, kind: true, version: true },
    });
  }

  /** O guard pergunta a cada pedido de quem está numa clínica. */
  async isPending(reader: LegalReader): Promise<boolean> {
    return (await this.find(reader)).length > 0;
  }

  /** O que falta aceitar, com o que a tela mostra de cada documento. */
  async pending(reader: LegalReader): Promise<PendingDocumentView[]> {
    const found = await this.find(reader);
    const texts = await this.prisma.legalDocumentVersion.findMany({
      where: { id: { in: found.map(({ current }) => current.id) } },
      select: { id: true, changeSummary: true, changeItems: true },
    });
    return found.map(({ current, previous, accepted }) => {
      const [text] = texts.filter(({ id }) => id === current.id);
      return {
        versionId: current.id,
        kind: current.kind as AcceptedKind,
        ...versionView(current),
        changeSummary: text.changeSummary,
        changeItems: text.changeItems as unknown as ChangeItem[],
        replaces: previous && versionView(previous),
        accepted: accepted.map(versionView),
      };
    });
  }

  /**
   * Registra o aceite, com a clínica aberta. Aceitar de novo a mesma versão (dois
   * cliques, outra aba) não grava outra vez.
   */
  async accept(
    reader: LegalReader,
    versionId: string,
    client: { ip: string; userAgent: string },
  ): Promise<void> {
    const { userId, clinicId } = reader;
    const versions = await this.versionsFor(reader);
    const target = pendingVersions(versions, reader).find(
      ({ current }) => current.id === versionId,
    );
    if (!target) {
      const asked = versions.find(({ id }) => id === versionId);
      if (asked && isAccepted(asked, reader)) return;
      throw new DomainException({
        code: ErrorCode.LEGAL_VERSION_OUTDATED,
        message:
          'Este documento foi atualizado. Leia a versão atual antes de aceitar.',
      });
    }
    const { kind, version } = target.current;
    await runAsClinic(clinicId, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.legalAcceptance.createMany({
          data: [
            {
              versionId,
              userId,
              clinicId,
              ip: client.ip.slice(0, 64),
              userAgent: client.userAgent.slice(0, 400),
            },
          ],
          skipDuplicates: true,
        });
        if (count === 0) return;
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: false },
          {
            action: 'legal.accepted',
            actorId: userId,
            entity: { type: 'LegalDocumentVersion', id: versionId },
            details: { document: kind, version },
            client,
          },
        );
      }),
    );
  }

  private async find(reader: LegalReader): Promise<PendingVersion[]> {
    return pendingVersions(await this.versionsFor(reader), reader);
  }

  /** Os aceites da pessoa valem em qualquer clínica: a leitura passa pelas duas. */
  private versionsFor({
    userId,
    clinicId,
  }: LegalReader): Promise<VersionRow[]> {
    return runAsSystem(() =>
      this.prisma.legalDocumentVersion.findMany({
        where: { kind: { in: [...ACCEPTED_KINDS] } },
        select: {
          id: true,
          kind: true,
          version: true,
          effectiveAt: true,
          acceptances: {
            where: {
              OR: [
                { userId },
                { clinicId, version: { kind: 'DATA_PROCESSING_AGREEMENT' } },
              ],
            },
            select: { userId: true, clinicId: true },
          },
        },
      }),
    );
  }
}

import { createHash, randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import { errorForLog } from '../../common/logging/error-for-log';
import { corsOrigins } from '../../config/cors-origins';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeCspReport } from './normalize-csp-report';

/**
 * Grava os bloqueios da CSP das nossas páginas (as origens do `CORS_ORIGIN`),
 * agrupados por página, diretiva e o que foi bloqueado.
 */
@Injectable()
export class CspReportService {
  private readonly logger = new Logger(CspReportService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Nunca lança: o navegador não tem o que fazer com um erro daqui. */
  async record(body: unknown, now: Date = new Date()): Promise<void> {
    try {
      const violation = normalizeCspReport(body, corsOrigins());
      if (!violation) return;
      const fingerprint = createHash('sha256')
        .update(
          JSON.stringify([
            violation.documentUri,
            violation.directive,
            violation.blockedUri,
            violation.disposition,
          ]),
        )
        .digest('hex');
      await runAsSystem(() =>
        this.prisma.$executeRaw(Prisma.sql`
          INSERT INTO "CspViolation" (id, fingerprint, "documentUri", directive,
            "blockedUri", disposition, "sourceFile", "lineNumber",
            "columnNumber", "firstSeenAt", "lastSeenAt")
          VALUES (${randomUUID()}, ${fingerprint}, ${violation.documentUri},
            ${violation.directive}, ${violation.blockedUri},
            ${violation.disposition}, ${violation.sourceFile},
            ${violation.lineNumber}, ${violation.columnNumber}, ${now}, ${now})
          ON CONFLICT (fingerprint) DO UPDATE SET
            count = "CspViolation".count + 1,
            "lastSeenAt" = EXCLUDED."lastSeenAt",
            "sourceFile" = EXCLUDED."sourceFile",
            "lineNumber" = EXCLUDED."lineNumber",
            "columnNumber" = EXCLUDED."columnNumber"
        `),
      );
    } catch (err: unknown) {
      this.logger.warn(
        `Não foi possível gravar o aviso de CSP: ${errorForLog(err).message}`,
      );
    }
  }
}

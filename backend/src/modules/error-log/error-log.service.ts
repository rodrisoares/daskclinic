import { createHash, randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import { errorForLog } from '../../common/logging/error-for-log';
import { scrubPii } from '../../common/logging/scrub-pii';
import { appVersion } from '../../config/app-version';
import { PrismaService } from '../../prisma/prisma.service';

/** Uma ocorrência de erro, como o filtro de erros a manda gravar. */
export interface ErrorRecord {
  method: string;
  endpoint: string;
  statusCode: number;
  /** A mensagem técnica do erro. Os dados pessoais saem aqui dentro. */
  message: string;
  stack?: string;
  /** Quem pedia, quando estava logado. */
  userId?: string;
  /** A clínica em que a pessoa estava. */
  clinicId?: string;
  /** O `X-Request-Id` da requisição. */
  requestId?: string;
}

/** Tetos das colunas do `ErrorLog`. */
export const METHOD_MAX = 8;
export const ENDPOINT_MAX = 300;
export const MESSAGE_MAX = 500;
export const STACK_MAX = 8000;
export const REQUEST_ID_MAX = 64;

const HOUR_MS = 3_600_000;

const UUID_IN_PATH =
  /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
const NUMBER_SEGMENT = /\/\d+(?=\/|$)/g;

/**
 * A rota para agrupar os erros: sem a query string, e com os ids trocados
 * por `:id`. Sem isso, cada paciente abriria uma linha nova para o mesmo erro.
 */
export function normalizeEndpoint(endpoint: string): string {
  const path = endpoint.split('?')[0] ?? '';
  return path
    .replace(UUID_IN_PATH, ':id')
    .replace(NUMBER_SEGMENT, '/:id')
    .slice(0, ENDPOINT_MAX);
}

/** O começo da hora (UTC) de um instante. */
export function hourStart(at: Date): Date {
  return new Date(Math.floor(at.getTime() / HOUR_MS) * HOUR_MS);
}

/**
 * O registro de erros: grava cada erro inesperado da API, agrupado por
 * método, rota, status e mensagem, sem dados pessoais. A tela de erros do
 * super admin lê daqui.
 */
@Injectable()
export class ErrorLogService {
  private readonly logger = new Logger(ErrorLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Grava uma ocorrência numa instrução só: cria o erro ou soma na linha que
   * já existe, conta na hora e em quem foi atingido, e reabre o erro que
   * estava resolvido. Grava como o sistema, porque as tabelas são só da
   * plataforma. Nunca lança: uma falha aqui não pode mudar a resposta, e só
   * vira um aviso no log.
   */
  async record(params: ErrorRecord, now: Date = new Date()): Promise<void> {
    try {
      const message =
        (scrubPii(params.message) ?? '').slice(0, MESSAGE_MAX) || 'unknown';
      const stack = scrubPii(params.stack)?.slice(0, STACK_MAX) || null;
      const messageHash = createHash('sha256').update(message).digest('hex');
      const method = params.method.toUpperCase().slice(0, METHOD_MAX);
      const endpoint = normalizeEndpoint(params.endpoint);
      const version = appVersion();
      const requestId = params.requestId?.slice(0, REQUEST_ID_MAX) ?? null;
      const userId = params.userId ?? null;
      const clinicId = params.clinicId ?? null;

      await runAsSystem(() =>
        this.prisma.$executeRaw(Prisma.sql`
          WITH e AS (
            INSERT INTO "ErrorLog" (id, method, endpoint, "statusCode", message,
              "messageHash", stack, "firstSeenAt", "lastSeenAt",
              "firstSeenVersion", "lastSeenVersion", "lastRequestId")
            VALUES (${randomUUID()}, ${method}, ${endpoint}, ${params.statusCode},
              ${message}, ${messageHash}, ${stack}, ${now}, ${now}, ${version},
              ${version}, ${requestId})
            ON CONFLICT (method, endpoint, "statusCode", "messageHash") DO UPDATE SET
              count = "ErrorLog".count + 1,
              "lastSeenAt" = EXCLUDED."lastSeenAt",
              "lastSeenVersion" = EXCLUDED."lastSeenVersion",
              "lastRequestId" = COALESCE(EXCLUDED."lastRequestId",
                "ErrorLog"."lastRequestId"),
              stack = COALESCE(EXCLUDED.stack, "ErrorLog".stack),
              "reopenedAt" = CASE WHEN "ErrorLog".status = 'RESOLVED'
                THEN EXCLUDED."lastSeenAt" ELSE "ErrorLog"."reopenedAt" END,
              "reopenedVersion" = CASE WHEN "ErrorLog".status = 'RESOLVED'
                THEN EXCLUDED."lastSeenVersion" ELSE "ErrorLog"."reopenedVersion" END,
              status = CASE WHEN "ErrorLog".status = 'RESOLVED'
                THEN 'OPEN'::"ErrorLogStatus" ELSE "ErrorLog".status END,
              "resolvedAt" = CASE WHEN "ErrorLog".status = 'RESOLVED'
                THEN NULL ELSE "ErrorLog"."resolvedAt" END
            RETURNING id
          ),
          h AS (
            INSERT INTO "ErrorLogHourly" ("errorLogId", hour, count)
            SELECT id, ${hourStart(now)}, 1 FROM e
            ON CONFLICT ("errorLogId", hour) DO UPDATE SET
              count = "ErrorLogHourly".count + 1
          )
          INSERT INTO "ErrorLogUser" (id, "errorLogId", "userId", "clinicId",
            count, "lastSeenAt")
          SELECT ${randomUUID()}, id, ${userId}::text, ${clinicId}::text, 1, ${now}
          FROM e
          WHERE ${userId}::text IS NOT NULL
          ON CONFLICT ("errorLogId", "userId", "clinicId") DO UPDATE SET
            count = "ErrorLogUser".count + 1,
            "lastSeenAt" = EXCLUDED."lastSeenAt"
        `),
      );
    } catch (err: unknown) {
      this.logger.warn(
        `Não foi possível gravar o erro no registro de erros: ${errorForLog(err).message}`,
      );
    }
  }
}

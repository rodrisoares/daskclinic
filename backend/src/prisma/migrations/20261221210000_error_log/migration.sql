-- Registro de erros da API: os 5xx agrupados por método, rota, status e
-- mensagem, com a contagem por hora e por pessoa atingida. As três tabelas
-- são do tipo PO: só a plataforma lê e grava. A API grava como SYSTEM.

CREATE TYPE "ErrorLogStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

CREATE TABLE "ErrorLog" (
    "id" TEXT NOT NULL,
    "method" VARCHAR(8) NOT NULL,
    "endpoint" VARCHAR(300) NOT NULL,
    "statusCode" INTEGER NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "messageHash" VARCHAR(64) NOT NULL,
    "stack" TEXT,
    "count" INTEGER NOT NULL DEFAULT 1,
    "status" "ErrorLogStatus" NOT NULL DEFAULT 'OPEN',
    "assigneeId" TEXT,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    "firstSeenVersion" VARCHAR(40),
    "lastSeenVersion" VARCHAR(40),
    "reopenedAt" TIMESTAMP(3),
    "reopenedVersion" VARCHAR(40),
    "lastRequestId" VARCHAR(64),

    CONSTRAINT "ErrorLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ErrorLog_method_endpoint_statusCode_messageHash_key"
    ON "ErrorLog"("method", "endpoint", "statusCode", "messageHash");
CREATE INDEX "ErrorLog_lastSeenAt_idx" ON "ErrorLog"("lastSeenAt" DESC);
CREATE INDEX "ErrorLog_status_idx" ON "ErrorLog"("status");
CREATE INDEX "ErrorLog_assigneeId_idx" ON "ErrorLog"("assigneeId");

SELECT public.enable_rls('"ErrorLog"', 'PO');

CREATE TABLE "ErrorLogHourly" (
    "errorLogId" TEXT NOT NULL,
    "hour" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ErrorLogHourly_pkey" PRIMARY KEY ("errorLogId", "hour"),
    CONSTRAINT "ErrorLogHourly_errorLogId_fkey" FOREIGN KEY ("errorLogId")
        REFERENCES "ErrorLog"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ErrorLogHourly_hour_idx" ON "ErrorLogHourly"("hour");

SELECT public.enable_rls('"ErrorLogHourly"', 'PO');

-- A clínica fica vazia fora de uma clínica. O índice único trata o vazio
-- como um valor só (NULLS NOT DISTINCT), para a mesma pessoa sem clínica
-- somar numa linha, e o ON CONFLICT da gravação achar essa linha.
CREATE TABLE "ErrorLogUser" (
    "id" TEXT NOT NULL,
    "errorLogId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clinicId" TEXT,
    "count" INTEGER NOT NULL DEFAULT 0,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ErrorLogUser_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ErrorLogUser_errorLogId_fkey" FOREIGN KEY ("errorLogId")
        REFERENCES "ErrorLog"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ErrorLogUser_errorLogId_userId_clinicId_key"
    ON "ErrorLogUser"("errorLogId", "userId", "clinicId") NULLS NOT DISTINCT;
CREATE INDEX "ErrorLogUser_userId_lastSeenAt_idx"
    ON "ErrorLogUser"("userId", "lastSeenAt" DESC);
CREATE INDEX "ErrorLogUser_clinicId_lastSeenAt_idx"
    ON "ErrorLogUser"("clinicId", "lastSeenAt" DESC);

SELECT public.enable_rls('"ErrorLogUser"', 'PO');

-- Segurança HTTP da API: as recusas do limite de tentativas (429) e os avisos
-- de bloqueio da CSP que o navegador manda.

-- Tipo T (sem RLS): as recusas acontecem antes do login.
CREATE TABLE "RateLimitHit" (
    "hour" TIMESTAMP(3) NOT NULL,
    "rule" VARCHAR(40) NOT NULL,
    "method" VARCHAR(8) NOT NULL,
    "route" VARCHAR(200) NOT NULL,
    "subject" VARCHAR(120) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RateLimitHit_pkey"
        PRIMARY KEY ("hour", "rule", "method", "route", "subject")
);

CREATE INDEX "RateLimitHit_subject_hour_idx"
    ON "RateLimitHit"("subject", "hour" DESC);

-- Tipo PO: só a plataforma lê e grava. A API grava como SYSTEM.
CREATE TABLE "CspViolation" (
    "id" TEXT NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "documentUri" VARCHAR(500) NOT NULL,
    "directive" VARCHAR(120) NOT NULL,
    "blockedUri" VARCHAR(500) NOT NULL,
    "disposition" VARCHAR(20) NOT NULL,
    "sourceFile" VARCHAR(500),
    "lineNumber" INTEGER,
    "columnNumber" INTEGER,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CspViolation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CspViolation_fingerprint_key"
    ON "CspViolation"("fingerprint");
CREATE INDEX "CspViolation_lastSeenAt_idx"
    ON "CspViolation"("lastSeenAt" DESC);

SELECT public.enable_rls('"CspViolation"', 'PO');

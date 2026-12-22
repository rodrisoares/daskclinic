-- O tema e o menu na conta, e a troca do e-mail de acesso.

CREATE TYPE "Theme" AS ENUM ('LIGHT', 'DARK');

ALTER TABLE "User" ADD COLUMN "theme" "Theme" NOT NULL DEFAULT 'LIGHT',
    ADD COLUMN "sidebarCollapsed" BOOLEAN;

CREATE TABLE "EmailChangeRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "previousEmail" VARCHAR(254) NOT NULL,
    "newEmail" VARCHAR(254) NOT NULL,
    "codeHash" VARCHAR(64) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "sendCount" INTEGER NOT NULL DEFAULT 1,
    "lastSentAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "undoneAt" TIMESTAMP(3),
    "confirmedIp" VARCHAR(45),
    "confirmedBrowser" VARCHAR(60),
    "confirmedOs" VARCHAR(60),
    "notMeTokenHash" VARCHAR(64),
    "notMeExpiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailChangeRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmailChangeRequest_notMeTokenHash_key" ON "EmailChangeRequest"("notMeTokenHash");

CREATE INDEX "EmailChangeRequest_userId_createdAt_idx" ON "EmailChangeRequest"("userId", "createdAt" DESC);

CREATE INDEX "EmailChangeRequest_previousEmail_idx" ON "EmailChangeRequest"("previousEmail");

ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Uma troca aberta por pessoa.
CREATE UNIQUE INDEX "EmailChangeRequest_open_key" ON "EmailChangeRequest"("userId")
    WHERE "confirmedAt" IS NULL AND "canceledAt" IS NULL;

ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_lowercase"
    CHECK ("newEmail" = lower("newEmail") AND "previousEmail" = lower("previousEmail"));

SELECT public.enable_rls('"EmailChangeRequest"', 'U');

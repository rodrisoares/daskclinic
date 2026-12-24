-- O acesso de suporte: alguém da plataforma vê a clínica como uma pessoa dela,
-- por tempo contado e com o motivo.

CREATE TYPE "SupportEndReason" AS ENUM ('MANUAL', 'EXPIRED', 'MEMBER_GONE', 'REPLACED', 'SESSION_ENDED');

CREATE TABLE "SupportAccess" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "platformUserId" TEXT NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "writeUnlockedUntil" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "endedReason" "SupportEndReason",

    CONSTRAINT "SupportAccess_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SupportAccessView" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "supportAccessId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ClinicRole" NOT NULL,
    "isHolder" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "wasUnlocked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SupportAccessView_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Session" ADD COLUMN "supportAccessId" TEXT;

-- O aviso leva o motivo inteiro, que tem até 500 letras.
ALTER TABLE "Notification" ALTER COLUMN "body" SET DATA TYPE VARCHAR(1000);

CREATE UNIQUE INDEX "SupportAccess_clinicId_id_key" ON "SupportAccess"("clinicId", "id");
CREATE INDEX "SupportAccess_clinicId_startedAt_idx" ON "SupportAccess"("clinicId", "startedAt" DESC);
CREATE INDEX "SupportAccess_platformUserId_idx" ON "SupportAccess"("platformUserId");
CREATE INDEX "SupportAccessView_clinicId_supportAccessId_idx" ON "SupportAccessView"("clinicId", "supportAccessId");
CREATE INDEX "SupportAccessView_userId_idx" ON "SupportAccessView"("userId");
CREATE INDEX "Session_supportAccessId_idx" ON "Session"("supportAccessId");
CREATE INDEX "AuditLog_clinicId_supportAccessId_idx" ON "AuditLog"("clinicId", "supportAccessId");

ALTER TABLE "SupportAccess" ADD CONSTRAINT "SupportAccess_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupportAccess" ADD CONSTRAINT "SupportAccess_platformUserId_fkey" FOREIGN KEY ("platformUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupportAccessView" ADD CONSTRAINT "SupportAccessView_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupportAccessView" ADD CONSTRAINT "SupportAccessView_clinicId_supportAccessId_fkey" FOREIGN KEY ("clinicId", "supportAccessId") REFERENCES "SupportAccess"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupportAccessView" ADD CONSTRAINT "SupportAccessView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Session" ADD CONSTRAINT "Session_supportAccessId_fkey" FOREIGN KEY ("supportAccessId") REFERENCES "SupportAccess"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_clinicId_supportAccessId_fkey" FOREIGN KEY ("clinicId", "supportAccessId") REFERENCES "SupportAccess"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Cada pessoa da plataforma tem um acesso por vez, e ele vê uma pessoa por vez.
CREATE UNIQUE INDEX "SupportAccess_one_open_per_staff" ON "SupportAccess"("platformUserId") WHERE "endedAt" IS NULL;
CREATE UNIQUE INDEX "SupportAccessView_one_open_per_access" ON "SupportAccessView"("supportAccessId") WHERE "endedAt" IS NULL;

ALTER TABLE "SupportAccess" ADD CONSTRAINT "SupportAccess_reason_given"
    CHECK (btrim("reason") <> '');
ALTER TABLE "SupportAccess" ADD CONSTRAINT "SupportAccess_ended"
    CHECK (("endedAt" IS NULL) = ("endedReason" IS NULL));

-- Uma ação do suporte diz em qual acesso foi e como quem.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_support_is_known"
    CHECK ("actorKind" <> 'SUPPORT' OR ("supportAccessId" IS NOT NULL AND "viewedAsUserId" IS NOT NULL));

SELECT public.enable_rls('"SupportAccess"', 'CP');
SELECT public.enable_rls('"SupportAccessView"', 'CP');

-- Contas, sessões, clínicas e vínculos, e os e-mails do sistema.

CREATE TYPE "PlatformRole" AS ENUM ('SUPER_ADMIN', 'ATTENDANT');

CREATE TYPE "ClinicRole" AS ENUM ('OWNER', 'RECEPTION', 'PROFESSIONAL');

CREATE TYPE "EmailStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SUPPRESSED');

CREATE TYPE "EmailSuppressionReason" AS ENUM ('BOUNCE', 'COMPLAINT', 'MANUAL');

CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(20),
    "passwordHash" VARCHAR(100) NOT NULL,
    "platformRole" "PlatformRole",
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "emailVerifiedAt" TIMESTAMP(3),
    "passwordChangedAt" TIMESTAMP(3),
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "tempPasswordExpiresAt" TIMESTAMP(3),
    "tempPasswordSetById" TEXT,
    "passwordResetTokenHash" VARCHAR(64),
    "passwordResetExpiresAt" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UserTwoFactor" (
    "userId" TEXT NOT NULL,
    "secretEncrypted" VARCHAR(300) NOT NULL,
    "enabledAt" TIMESTAMP(3),
    "lastUsedStep" INTEGER,
    "recoveryCodeHashes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "recoveryCodesGeneratedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserTwoFactor_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "previousTokenHash" VARCHAR(64),
    "rotatedAt" TIMESTAMP(3),
    "persistent" BOOLEAN NOT NULL DEFAULT false,
    "activeClinicId" TEXT,
    "userAgent" VARCHAR(400),
    "browser" VARCHAR(60),
    "os" VARCHAR(60),
    "device" VARCHAR(40),
    "ip" VARCHAR(64),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" VARCHAR(60),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Clinic" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "timezone" VARCHAR(60) NOT NULL DEFAULT 'America/Sao_Paulo',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Clinic_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicMember" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ClinicRole" NOT NULL,
    "isHolder" BOOLEAN NOT NULL DEFAULT false,
    "alsoAttends" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),
    "deactivatedById" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAccessAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicMember_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmailLog" (
    "id" TEXT NOT NULL,
    "to" VARCHAR(254) NOT NULL,
    "subject" VARCHAR(300) NOT NULL,
    "template" VARCHAR(80) NOT NULL,
    "status" "EmailStatus" NOT NULL DEFAULT 'PENDING',
    "provider" VARCHAR(40) NOT NULL,
    "error" VARCHAR(1000),
    "providerMessageId" VARCHAR(100),
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "bouncedAt" TIMESTAMP(3),
    "complainedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EmailSuppression" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "reason" "EmailSuppressionReason" NOT NULL,
    "detail" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailSuppression_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

CREATE UNIQUE INDEX "User_passwordResetTokenHash_key" ON "User"("passwordResetTokenHash");

CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

CREATE INDEX "Session_activeClinicId_idx" ON "Session"("activeClinicId");

CREATE UNIQUE INDEX "Clinic_slug_key" ON "Clinic"("slug");

CREATE INDEX "ClinicMember_userId_idx" ON "ClinicMember"("userId");

CREATE UNIQUE INDEX "ClinicMember_clinicId_userId_key" ON "ClinicMember"("clinicId", "userId");

CREATE UNIQUE INDEX "ClinicMember_clinicId_id_key" ON "ClinicMember"("clinicId", "id");

CREATE UNIQUE INDEX "EmailLog_providerMessageId_key" ON "EmailLog"("providerMessageId");

CREATE INDEX "EmailLog_status_createdAt_idx" ON "EmailLog"("status", "createdAt" DESC);

CREATE INDEX "EmailLog_to_createdAt_idx" ON "EmailLog"("to", "createdAt" DESC);

CREATE UNIQUE INDEX "EmailSuppression_email_key" ON "EmailSuppression"("email");

ALTER TABLE "User" ADD CONSTRAINT "User_tempPasswordSetById_fkey" FOREIGN KEY ("tempPasswordSetById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "UserTwoFactor" ADD CONSTRAINT "UserTwoFactor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session" ADD CONSTRAINT "Session_activeClinicId_fkey" FOREIGN KEY ("activeClinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ClinicMember" ADD CONSTRAINT "ClinicMember_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicMember" ADD CONSTRAINT "ClinicMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ClinicMember" ADD CONSTRAINT "ClinicMember_deactivatedById_fkey" FOREIGN KEY ("deactivatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- O login procura o e-mail em minúsculas: um com maiúscula nunca entraria.
ALTER TABLE "User" ADD CONSTRAINT "User_email_lowercase" CHECK ("email" = lower("email"));

-- Um titular só por clínica, sempre um dono ativo.
CREATE UNIQUE INDEX "ClinicMember_holder_key" ON "ClinicMember"("clinicId") WHERE "isHolder";
ALTER TABLE "ClinicMember" ADD CONSTRAINT "ClinicMember_holder_is_owner"
    CHECK (NOT "isHolder" OR ("role" = 'OWNER' AND "isActive"));
-- "Eu também atendo" é só do dono: o profissional já atende.
ALTER TABLE "ClinicMember" ADD CONSTRAINT "ClinicMember_attends_is_owner"
    CHECK (NOT "alsoAttends" OR "role" = 'OWNER');

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
SELECT public.enable_rls('"UserTwoFactor"', 'U');
SELECT public.enable_rls('"Session"', 'U');
SELECT public.enable_rls('"Clinic"', 'CP', 'id');
SELECT public.enable_rls('"ClinicMember"', 'CP');
SELECT public.enable_rls('"EmailLog"', 'PO');
SELECT public.enable_rls('"EmailSuppression"', 'PO');

-- A conta tem regra própria: além da pessoa e da plataforma, quem está na
-- mesma clínica ativa lê (o nome de quem agendou, a lista da equipe). Só a
-- própria pessoa grava.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "User" FORCE ROW LEVEL SECURITY;
CREATE POLICY rls_read ON "User" FOR SELECT USING (
    "id" = public.app_user_id()
    OR public.app_platform_role() IS NOT NULL
    OR EXISTS (
        SELECT 1 FROM "ClinicMember" m
         WHERE m."userId" = "User"."id" AND m."clinicId" = public.app_clinic_id()
    )
);
CREATE POLICY rls_write ON "User"
    USING ("id" = public.app_user_id())
    WITH CHECK ("id" = public.app_user_id());

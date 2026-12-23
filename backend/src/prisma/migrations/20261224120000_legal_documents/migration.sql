-- As versões dos documentos da DaskClinic e o aceite de cada pessoa.

CREATE TYPE "LegalDocumentKind" AS ENUM ('TERMS_OF_USE', 'PRIVACY_POLICY', 'DATA_PROCESSING_AGREEMENT', 'LINK_PRIVACY_POLICY');

-- A última vez em que a página foi aberta nesta sessão: só as versões que já
-- valiam nessa hora pedem o aceite.
ALTER TABLE "Session" ADD COLUMN "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "LegalDocumentVersion" (
    "id" TEXT NOT NULL,
    "kind" "LegalDocumentKind" NOT NULL,
    "version" INTEGER NOT NULL,
    "body" TEXT NOT NULL,
    "changeSummary" VARCHAR(500) NOT NULL,
    "changeItems" JSONB NOT NULL DEFAULT '[]',
    "isProvisional" BOOLEAN NOT NULL DEFAULT false,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalDocumentVersion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LegalAcceptance" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "ip" VARCHAR(64),
    "userAgent" VARCHAR(400),
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LegalDocumentVersion_kind_version_key" ON "LegalDocumentVersion"("kind", "version");

CREATE INDEX "LegalDocumentVersion_createdById_idx" ON "LegalDocumentVersion"("createdById");

CREATE UNIQUE INDEX "LegalAcceptance_versionId_userId_clinicId_key" ON "LegalAcceptance"("versionId", "userId", "clinicId");

CREATE INDEX "LegalAcceptance_userId_idx" ON "LegalAcceptance"("userId");

CREATE INDEX "LegalAcceptance_clinicId_idx" ON "LegalAcceptance"("clinicId");

ALTER TABLE "LegalDocumentVersion" ADD CONSTRAINT "LegalDocumentVersion_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "LegalDocumentVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
ALTER TABLE "LegalDocumentVersion" ADD CONSTRAINT "LegalDocumentVersion_version_positive"
    CHECK ("version" > 0);

SELECT public.enable_rls('"LegalDocumentVersion"', 'P');
SELECT public.enable_rls('"LegalAcceptance"', 'CP');

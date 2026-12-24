-- O painel da plataforma: a clínica criada pelo super admin, com o convite de
-- quem vai ser titular, o tipo do bloqueio, a troca do e-mail de acesso pelo
-- suporte, a próxima tabela de preços e a edição de um documento agendado.

CREATE TYPE "ClinicType" AS ENUM ('FACIAL_AND_BODY', 'FACIAL_HARMONIZATION', 'BODY', 'MICROPIGMENTATION', 'LASER_HAIR_REMOVAL', 'DERMATOLOGY', 'OTHER');
CREATE TYPE "ClinicBlockKind" AS ENUM ('FRAUD', 'ABUSE', 'COURT_ORDER');

ALTER TABLE "User" ADD COLUMN "clinicsView" "ListView" NOT NULL DEFAULT 'CARDS';

ALTER TABLE "Clinic"
    ADD COLUMN "type" "ClinicType",
    ADD COLUMN "blockedKind" "ClinicBlockKind",
    ADD COLUMN "createdById" TEXT;

ALTER TABLE "ClinicInvite" ADD COLUMN "becomesHolder" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "EmailChangeRequest"
    ALTER COLUMN "codeHash" DROP NOT NULL,
    ADD COLUMN "confirmTokenHash" VARCHAR(64);

ALTER TABLE "PriceTable"
    ADD COLUMN "number" INTEGER,
    ADD COLUMN "existingClinicsFrom" TIMESTAMP(3),
    ADD COLUMN "canceledAt" TIMESTAMP(3),
    ADD COLUMN "canceledById" TEXT;
UPDATE "PriceTable" t SET "number" = n.position
  FROM (SELECT "id", row_number() OVER (ORDER BY "validFrom", "createdAt") AS position FROM "PriceTable") n
 WHERE n."id" = t."id";
ALTER TABLE "PriceTable" ALTER COLUMN "number" SET NOT NULL;

ALTER TABLE "LegalDocumentVersion"
    ADD COLUMN "updatedAt" TIMESTAMP(3),
    ADD COLUMN "updatedById" TEXT;

CREATE TABLE "PriceChange" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "priceTableId" TEXT NOT NULL,
    "appliesAt" TIMESTAMP(3) NOT NULL,
    "notifiedAt" TIMESTAMP(3),
    "appliedAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceChange_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Clinic_createdById_idx" ON "Clinic"("createdById");
CREATE UNIQUE INDEX "EmailChangeRequest_confirmTokenHash_key" ON "EmailChangeRequest"("confirmTokenHash");
CREATE UNIQUE INDEX "PriceTable_number_key" ON "PriceTable"("number");
CREATE INDEX "PriceTable_canceledById_idx" ON "PriceTable"("canceledById");
CREATE INDEX "LegalDocumentVersion_updatedById_idx" ON "LegalDocumentVersion"("updatedById");
CREATE UNIQUE INDEX "PriceChange_clinicId_priceTableId_key" ON "PriceChange"("clinicId", "priceTableId");
CREATE INDEX "PriceChange_priceTableId_idx" ON "PriceChange"("priceTableId");

ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PriceTable" ADD CONSTRAINT "PriceTable_canceledById_fkey" FOREIGN KEY ("canceledById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LegalDocumentVersion" ADD CONSTRAINT "LegalDocumentVersion_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_priceTableId_fkey" FOREIGN KEY ("priceTableId") REFERENCES "PriceTable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Até aqui, só o seed bloqueava uma clínica.
UPDATE "Clinic" SET "blockedKind" = 'ABUSE' WHERE "blockedAt" IS NOT NULL;
ALTER TABLE "Clinic" DROP CONSTRAINT "Clinic_blocked";
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_blocked"
    CHECK (("blockedAt" IS NULL) = ("blockedReason" IS NULL)
       AND ("blockedAt" IS NULL) = ("blockedKind" IS NULL)
       AND ("blockedAt" IS NULL) = ("blockedById" IS NULL));

-- Sem as duas datas, o teste ainda não começou: falta aceitarem o convite.
ALTER TABLE "Subscription" DROP CONSTRAINT "Subscription_trial_dates";
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_trial_dates"
    CHECK ("status" <> 'TRIAL'
        OR ("trialStartedAt" IS NULL AND "trialEndsAt" IS NULL)
        OR ("trialStartedAt" IS NOT NULL AND "trialEndsAt" IS NOT NULL AND "trialEndsAt" > "trialStartedAt"));

-- Quem vai ser titular entra como dono, e há um convite desses por clínica.
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_holder_is_owner"
    CHECK (NOT "becomesHolder" OR "role" = 'OWNER');
CREATE UNIQUE INDEX "ClinicInvite_one_holder_per_clinic" ON "ClinicInvite"("clinicId") WHERE "becomesHolder";

-- A troca do e-mail se confirma por um código ou por um link.
ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_one_proof"
    CHECK (("codeHash" IS NULL) <> ("confirmTokenHash" IS NULL));

ALTER TABLE "PriceTable" ADD CONSTRAINT "PriceTable_canceled"
    CHECK (("canceledAt" IS NULL) = ("canceledById" IS NULL));

-- O painel mostra os convites de cada clínica.
SELECT public.enable_rls('"ClinicInvite"', 'CP');
SELECT public.enable_rls('"PriceChange"', 'CP');

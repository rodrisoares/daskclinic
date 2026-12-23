-- A situação da assinatura, o bloqueio da clínica, os avisos já enviados e o
-- registro das tarefas agendadas.

CREATE TYPE "SubscriptionNoticeKind" AS ENUM ('TRIAL_3_DAYS', 'TRIAL_1_DAY', 'READ_ONLY');
CREATE TYPE "CronStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED');

ALTER TABLE "Clinic"
    ADD COLUMN "blockedAt" TIMESTAMP(3),
    ADD COLUMN "blockedReason" VARCHAR(500),
    ADD COLUMN "blockedById" TEXT;

ALTER TABLE "Subscription"
    ADD COLUMN "pastDueSince" TIMESTAMP(3),
    ADD COLUMN "readOnlySince" TIMESTAMP(3),
    ADD COLUMN "cancelEffectiveAt" TIMESTAMP(3),
    ADD COLUMN "purgeAt" TIMESTAMP(3);

ALTER TABLE "ClinicMember" ADD COLUMN "trialNoticeDismissedUntil" TIMESTAMP(3);

CREATE TABLE "SubscriptionNotice" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "kind" "SubscriptionNoticeKind" NOT NULL,
    "reference" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionNotice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CronExecution" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "status" "CronStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "error" VARCHAR(2000),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "CronExecution_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Clinic_blockedById_idx" ON "Clinic"("blockedById");
CREATE UNIQUE INDEX "SubscriptionNotice_clinicId_kind_reference_key" ON "SubscriptionNotice"("clinicId", "kind", "reference");
CREATE UNIQUE INDEX "CronExecution_name_scheduledFor_key" ON "CronExecution"("name", "scheduledFor");

ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_blockedById_fkey" FOREIGN KEY ("blockedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SubscriptionNotice" ADD CONSTRAINT "SubscriptionNotice_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_blocked"
    CHECK (("blockedAt" IS NULL) = ("blockedReason" IS NULL) AND ("blockedAt" IS NULL) = ("blockedById" IS NULL));
-- Cada situação com a data que a explica.
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_situation_dates"
    CHECK (("status" <> 'PAST_DUE' OR "pastDueSince" IS NOT NULL)
       AND ("status" = 'READ_ONLY') = ("readOnlySince" IS NOT NULL)
       AND ("status" <> 'CANCELED' OR ("cancelEffectiveAt" IS NOT NULL AND "purgeAt" > "cancelEffectiveAt")));

SELECT public.enable_rls('"SubscriptionNotice"', 'C');
SELECT public.enable_rls('"CronExecution"', 'PO');

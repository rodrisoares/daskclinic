-- O cadastro da clínica pelo site, a tabela de preços e a assinatura.

CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'READ_ONLY', 'CANCELED');
CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'SEMIANNUAL', 'ANNUAL');

CREATE TABLE "PendingSignup" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "emailTaken" BOOLEAN NOT NULL DEFAULT false,
    "name" VARCHAR(120) NOT NULL,
    "passwordHash" VARCHAR(100) NOT NULL,
    "clinicName" VARCHAR(120) NOT NULL,
    "seats" INTEGER NOT NULL,
    "acceptedVersionIds" TEXT[],
    "ip" VARCHAR(64),
    "userAgent" VARCHAR(400),
    "codeHash" VARCHAR(64) NOT NULL,
    "codeAttempts" INTEGER NOT NULL DEFAULT 0,
    "codeExpiresAt" TIMESTAMP(3) NOT NULL,
    "linkTokenHash" VARCHAR(64) NOT NULL,
    "linkExpiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingSignup_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PriceTable" (
    "id" TEXT NOT NULL,
    "baseMonthlyCents" INTEGER NOT NULL,
    "seatMonthlyCents" INTEGER NOT NULL,
    "semiannualDiscountPct" INTEGER NOT NULL,
    "annualDiscountPct" INTEGER NOT NULL,
    "validFrom" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceTable_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Subscription" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "status" "SubscriptionStatus" NOT NULL,
    "priceTableId" TEXT NOT NULL,
    "cycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
    "seats" INTEGER NOT NULL,
    "trialStartedAt" TIMESTAMP(3),
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PendingSignup_linkTokenHash_key" ON "PendingSignup"("linkTokenHash");
CREATE INDEX "PendingSignup_email_idx" ON "PendingSignup"("email");
CREATE INDEX "PendingSignup_linkExpiresAt_idx" ON "PendingSignup"("linkExpiresAt");
CREATE INDEX "PriceTable_validFrom_idx" ON "PriceTable"("validFrom" DESC);
CREATE INDEX "PriceTable_createdById_idx" ON "PriceTable"("createdById");
CREATE UNIQUE INDEX "Subscription_clinicId_key" ON "Subscription"("clinicId");
CREATE INDEX "Subscription_priceTableId_idx" ON "Subscription"("priceTableId");

ALTER TABLE "PriceTable" ADD CONSTRAINT "PriceTable_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_priceTableId_fkey" FOREIGN KEY ("priceTableId") REFERENCES "PriceTable"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
ALTER TABLE "PendingSignup" ADD CONSTRAINT "PendingSignup_email_lowercase" CHECK ("email" = lower("email"));
ALTER TABLE "PendingSignup" ADD CONSTRAINT "PendingSignup_seats_positive" CHECK ("seats" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_seats_positive" CHECK ("seats" > 0);
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_trial_dates"
    CHECK ("status" <> 'TRIAL' OR ("trialStartedAt" IS NOT NULL AND "trialEndsAt" IS NOT NULL AND "trialEndsAt" > "trialStartedAt"));
ALTER TABLE "PriceTable" ADD CONSTRAINT "PriceTable_values"
    CHECK ("baseMonthlyCents" >= 0 AND "seatMonthlyCents" >= 0
       AND "semiannualDiscountPct" BETWEEN 0 AND 100 AND "annualDiscountPct" BETWEEN 0 AND 100);

SELECT public.enable_rls('"PriceTable"', 'P');
SELECT public.enable_rls('"Subscription"', 'CP');

-- A primeira tabela: R$ 79,90 com 1 vaga, mais R$ 22,90 por vaga.
INSERT INTO "PriceTable" ("id", "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom")
VALUES ('4c9c070d-06da-5805-bba4-718161fe9258', 7990, 2290, 10, 25, '2026-12-15 03:00:00');

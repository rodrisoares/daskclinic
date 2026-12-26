-- O passo a passo inicial da clínica, e o Instagram dela.

ALTER TABLE "Clinic" ADD COLUMN "instagram" VARCHAR(30);
ALTER TABLE "Clinic" ADD COLUMN "onboardingStep" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Clinic" ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);

-- As clínicas que já existem estão prontas.
UPDATE "Clinic" SET "onboardingStep" = 7, "onboardingCompletedAt" = CURRENT_TIMESTAMP;

ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_onboarding_step"
    CHECK ("onboardingStep" BETWEEN 1 AND 7);
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_instagram"
    CHECK ("instagram" ~ '^[a-z0-9._]{1,30}$');

-- O convite para a equipe, o histórico das vagas e quem pediu a troca do e-mail.

CREATE TYPE "InviteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'CANCELED');
CREATE TYPE "SeatChangeSource" AS ENUM ('OWNER', 'PLATFORM');

CREATE TABLE "ClinicInvite" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "role" "ClinicRole" NOT NULL,
    "alsoAttends" BOOLEAN NOT NULL DEFAULT false,
    "tokenHash" VARCHAR(64) NOT NULL,
    "status" "InviteStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "sendCount" INTEGER NOT NULL DEFAULT 1,
    "lastSentAt" TIMESTAMP(3) NOT NULL,
    "newInviteRequestedAt" TIMESTAMP(3),
    "invitedById" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "acceptedUserId" TEXT,
    "canceledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicInvite_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SeatChange" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "fromSeats" INTEGER NOT NULL,
    "toSeats" INTEGER NOT NULL,
    "source" "SeatChangeSource" NOT NULL,
    "changedById" TEXT NOT NULL,
    "reason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SeatChange_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "EmailChangeRequest"
    ADD COLUMN "requestedById" TEXT,
    ADD COLUMN "requestedClinicId" TEXT;

CREATE UNIQUE INDEX "ClinicInvite_tokenHash_key" ON "ClinicInvite"("tokenHash");
CREATE INDEX "ClinicInvite_clinicId_status_idx" ON "ClinicInvite"("clinicId", "status");
CREATE INDEX "ClinicInvite_invitedById_idx" ON "ClinicInvite"("invitedById");
CREATE INDEX "ClinicInvite_acceptedUserId_idx" ON "ClinicInvite"("acceptedUserId");
CREATE INDEX "SeatChange_clinicId_createdAt_idx" ON "SeatChange"("clinicId", "createdAt" DESC);
CREATE INDEX "SeatChange_changedById_idx" ON "SeatChange"("changedById");
CREATE INDEX "EmailChangeRequest_requestedById_idx" ON "EmailChangeRequest"("requestedById");
CREATE INDEX "EmailChangeRequest_requestedClinicId_idx" ON "EmailChangeRequest"("requestedClinicId");

ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_acceptedUserId_fkey" FOREIGN KEY ("acceptedUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeatChange" ADD CONSTRAINT "SeatChange_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SeatChange" ADD CONSTRAINT "SeatChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EmailChangeRequest" ADD CONSTRAINT "EmailChangeRequest_requestedClinicId_fkey" FOREIGN KEY ("requestedClinicId") REFERENCES "Clinic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Um convite aberto por e-mail em cada clínica. O vencido também conta: ele
-- continua na lista até ser reenviado ou descartado.
CREATE UNIQUE INDEX "ClinicInvite_one_open_per_email" ON "ClinicInvite"("clinicId", "email") WHERE "status" = 'PENDING';
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_email_lowercase" CHECK ("email" = lower("email"));
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_attends_only_owner" CHECK (NOT "alsoAttends" OR "role" = 'OWNER');
ALTER TABLE "ClinicInvite" ADD CONSTRAINT "ClinicInvite_status_dates"
    CHECK (("status" = 'ACCEPTED') = ("acceptedAt" IS NOT NULL AND "acceptedUserId" IS NOT NULL)
       AND ("status" = 'CANCELED') = ("canceledAt" IS NOT NULL));
ALTER TABLE "SeatChange" ADD CONSTRAINT "SeatChange_seats" CHECK ("fromSeats" > 0 AND "toSeats" > 0 AND "fromSeats" <> "toSeats");
ALTER TABLE "SeatChange" ADD CONSTRAINT "SeatChange_platform_reason" CHECK ("source" <> 'PLATFORM' OR "reason" IS NOT NULL);

SELECT public.enable_rls('"ClinicInvite"', 'C');
SELECT public.enable_rls('"SeatChange"', 'CP');
SELECT public.make_insert_only('"SeatChange"');

-- O pedido de titularidade e os papéis que cada clínica obriga a usar o 2FA.

CREATE TYPE "OwnershipTransferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELED');

CREATE TABLE "OwnershipTransfer" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "fromUserId" TEXT NOT NULL,
    "toUserId" TEXT NOT NULL,
    "status" "OwnershipTransferStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "OwnershipTransfer_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TwoFactorRequirement" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "role" "ClinicRole" NOT NULL,
    "requiredById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TwoFactorRequirement_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Session" ADD COLUMN "twoFactorDue" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "OwnershipTransfer_clinicId_status_respondedAt_idx" ON "OwnershipTransfer"("clinicId", "status", "respondedAt" DESC);
CREATE INDEX "OwnershipTransfer_fromUserId_idx" ON "OwnershipTransfer"("fromUserId");
CREATE INDEX "OwnershipTransfer_toUserId_idx" ON "OwnershipTransfer"("toUserId");
CREATE UNIQUE INDEX "TwoFactorRequirement_clinicId_role_key" ON "TwoFactorRequirement"("clinicId", "role");
CREATE INDEX "TwoFactorRequirement_requiredById_idx" ON "TwoFactorRequirement"("requiredById");

ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_toUserId_fkey" FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TwoFactorRequirement" ADD CONSTRAINT "TwoFactorRequirement_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TwoFactorRequirement" ADD CONSTRAINT "TwoFactorRequirement_requiredById_fkey" FOREIGN KEY ("requiredById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Um pedido aberto por clínica.
CREATE UNIQUE INDEX "OwnershipTransfer_one_open_per_clinic" ON "OwnershipTransfer"("clinicId") WHERE "status" = 'PENDING';
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_people" CHECK ("fromUserId" <> "toUserId");
ALTER TABLE "OwnershipTransfer" ADD CONSTRAINT "OwnershipTransfer_status_date" CHECK (("status" = 'PENDING') = ("respondedAt" IS NULL));

SELECT public.enable_rls('"OwnershipTransfer"', 'C');
SELECT public.enable_rls('"TwoFactorRequirement"', 'CP');

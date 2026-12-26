-- Como a pessoa pediu para não receber promoções, e quem mudou as observações.

CREATE TYPE "PromotionsRequest" AS ENUM ('IN_PERSON', 'WHATSAPP', 'PHONE');

ALTER TABLE "Patient" ADD COLUMN "noPromotionsVia" "PromotionsRequest";
ALTER TABLE "Patient" ADD COLUMN "notesEditedAt" TIMESTAMP(3);
ALTER TABLE "Patient" ADD COLUMN "notesEditedById" TEXT;

CREATE INDEX "Patient_notesEditedById_idx" ON "Patient"("notesEditedById");
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_notesEditedById_fkey" FOREIGN KEY ("notesEditedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Os dois só existem com o que explicam.
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_promotions_request"
    CHECK ("noPromotions" OR "noPromotionsVia" IS NULL);
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_notes_editor"
    CHECK ("notesEditedAt" IS NOT NULL OR "notesEditedById" IS NULL);

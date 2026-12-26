-- O catálogo de serviços da clínica e as categorias dele.

CREATE TYPE "ServiceKind" AS ENUM ('PROCEDURE', 'CONSULTATION');
CREATE TYPE "ConsultationKind" AS ENUM ('EVALUATION', 'RETURN', 'OTHER');

ALTER TABLE "User" ADD COLUMN "servicesView" "ListView" NOT NULL DEFAULT 'CARDS';

CREATE TABLE "ServiceCategory" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceCategory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "kind" "ServiceKind" NOT NULL,
    "consultationKind" "ConsultationKind",
    "durationMinutes" INTEGER NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "color" VARCHAR(7) NOT NULL,
    "prepMinutes" INTEGER NOT NULL DEFAULT 0,
    "waitStartMinutes" INTEGER,
    "waitDurationMinutes" INTEGER,
    "showOnline" BOOLEAN NOT NULL DEFAULT false,
    "showPriceOnline" BOOLEAN NOT NULL DEFAULT false,
    "returnAfterDays" INTEGER,
    "suggestedSessions" INTEGER,
    "preInstructions" VARCHAR(2000),
    "postInstructions" VARCHAR(2000),
    "protocolSteps" JSONB,
    "protocolUpdatedAt" TIMESTAMP(3),
    "protocolUpdatedById" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ServiceCategory_clinicId_id_key" ON "ServiceCategory"("clinicId", "id");
CREATE UNIQUE INDEX "ServiceCategory_clinicId_sortOrder_key" ON "ServiceCategory"("clinicId", "sortOrder");
CREATE UNIQUE INDEX "Service_clinicId_id_key" ON "Service"("clinicId", "id");
CREATE INDEX "Service_clinicId_categoryId_idx" ON "Service"("clinicId", "categoryId");
CREATE INDEX "Service_protocolUpdatedById_idx" ON "Service"("protocolUpdatedById");

ALTER TABLE "ServiceCategory" ADD CONSTRAINT "ServiceCategory_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_clinicId_categoryId_fkey" FOREIGN KEY ("clinicId", "categoryId") REFERENCES "ServiceCategory"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_protocolUpdatedById_fkey" FOREIGN KEY ("protocolUpdatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
ALTER TABLE "ServiceCategory" ADD CONSTRAINT "ServiceCategory_sort_order"
    CHECK ("sortOrder" BETWEEN 1 AND 5);
ALTER TABLE "ServiceCategory" ADD CONSTRAINT "ServiceCategory_has_name"
    CHECK (btrim("name") <> '');
-- Dois nomes podem trocar de lugar: a conferência é no fim da transação, o que
-- um índice único não faz.
ALTER TABLE "ServiceCategory" ADD CONSTRAINT "ServiceCategory_name_unique"
    EXCLUDE USING btree ("clinicId" WITH =, public.normalize_for_search("name") WITH =)
    DEFERRABLE INITIALLY DEFERRED;

-- Conta também os inativos, e não diferencia maiúsculas nem acentos.
CREATE UNIQUE INDEX "Service_name_unique"
    ON "Service"("clinicId", public.normalize_for_search("name"));

ALTER TABLE "Service" ADD CONSTRAINT "Service_has_name"
    CHECK (btrim("name") <> '');
ALTER TABLE "Service" ADD CONSTRAINT "Service_kind_fields"
    CHECK (("kind" = 'CONSULTATION') = ("consultationKind" IS NOT NULL));
ALTER TABLE "Service" ADD CONSTRAINT "Service_limits"
    CHECK ("durationMinutes" BETWEEN 5 AND 720
       AND "priceCents" BETWEEN 0 AND 9999999
       AND "prepMinutes" BETWEEN 0 AND 240
       AND "returnAfterDays" BETWEEN 1 AND 730
       AND "suggestedSessions" BETWEEN 1 AND 100);
ALTER TABLE "Service" ADD CONSTRAINT "Service_color"
    CHECK ("color" ~ '^#[0-9A-F]{6}$');
ALTER TABLE "Service" ADD CONSTRAINT "Service_wait"
    CHECK (num_nonnulls("waitStartMinutes", "waitDurationMinutes") IN (0, 2)
       AND "waitStartMinutes" >= 1
       AND "waitDurationMinutes" >= 1
       AND "waitStartMinutes" + "waitDurationMinutes" <= "durationMinutes");
ALTER TABLE "Service" ADD CONSTRAINT "Service_active"
    CHECK ("isActive" = ("deactivatedAt" IS NULL)
       AND ("isActive" OR NOT "showOnline"));
-- Sem passos, o protocolo é vazio, e não uma lista vazia.
ALTER TABLE "Service" ADD CONSTRAINT "Service_protocol"
    CHECK (("protocolSteps" IS NULL) = ("protocolUpdatedAt" IS NULL)
       AND ("protocolSteps" IS NOT NULL OR "protocolUpdatedById" IS NULL)
       AND (jsonb_typeof("protocolSteps") = 'array') IS NOT FALSE
       AND CASE WHEN jsonb_typeof("protocolSteps") = 'array'
                THEN jsonb_array_length("protocolSteps") BETWEEN 1 AND 50 END);

-- ---------------------------------------------------------------------------
-- As clínicas que já existem ganham as 5 categorias
-- ---------------------------------------------------------------------------
INSERT INTO "ServiceCategory" ("id", "clinicId", "sortOrder", "name", "updatedAt")
SELECT gen_random_uuid()::text, c."id", k."sortOrder", k."name", timezone('UTC', now())
  FROM "Clinic" c
 CROSS JOIN (VALUES
    (1, 'Facial'),
    (2, 'Corporal'),
    (3, 'Injetáveis'),
    (4, 'Capilar'),
    (5, 'Outros')
 ) AS k("sortOrder", "name");

SELECT public.enable_rls('"ServiceCategory"', 'C');
SELECT public.enable_rls('"Service"', 'C');

-- Quem tem agenda: o perfil profissional, a grade e os serviços que realiza,
-- com o preço, a duração e a versão do protocolo próprios.

ALTER TYPE "StoredFileKind" ADD VALUE 'PROFESSIONAL_PHOTO';

CREATE TABLE "ProfessionalProfile" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "displayName" VARCHAR(120) NOT NULL,
    "specialty" VARCHAR(80),
    "council" VARCHAR(40),
    "color" VARCHAR(7) NOT NULL,
    "photoFileId" TEXT,
    "showOnline" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfessionalProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkSchedule" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opensAt" VARCHAR(5) NOT NULL,
    "closesAt" VARCHAR(5) NOT NULL,

    CONSTRAINT "WorkSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfessionalService" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "priceCents" INTEGER,
    "durationMinutes" INTEGER,
    "protocolSteps" JSONB,
    "protocolUpdatedAt" TIMESTAMP(3),
    "protocolUpdatedById" TEXT,
    "protocolSeenSteps" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfessionalService_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProfessionalProfile_clinicId_id_key" ON "ProfessionalProfile"("clinicId", "id");
CREATE UNIQUE INDEX "ProfessionalProfile_clinicId_memberId_key" ON "ProfessionalProfile"("clinicId", "memberId");
CREATE INDEX "ProfessionalProfile_clinicId_photoFileId_idx" ON "ProfessionalProfile"("clinicId", "photoFileId");
CREATE UNIQUE INDEX "WorkSchedule_clinicId_professionalId_weekday_opensAt_key" ON "WorkSchedule"("clinicId", "professionalId", "weekday", "opensAt");
CREATE UNIQUE INDEX "ProfessionalService_clinicId_professionalId_serviceId_key" ON "ProfessionalService"("clinicId", "professionalId", "serviceId");
CREATE INDEX "ProfessionalService_clinicId_serviceId_idx" ON "ProfessionalService"("clinicId", "serviceId");
CREATE INDEX "ProfessionalService_protocolUpdatedById_idx" ON "ProfessionalService"("protocolUpdatedById");

ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_clinicId_memberId_fkey" FOREIGN KEY ("clinicId", "memberId") REFERENCES "ClinicMember"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_clinicId_photoFileId_fkey" FOREIGN KEY ("clinicId", "photoFileId") REFERENCES "StoredFile"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_clinicId_professionalId_fkey" FOREIGN KEY ("clinicId", "professionalId") REFERENCES "ProfessionalProfile"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_clinicId_professionalId_fkey" FOREIGN KEY ("clinicId", "professionalId") REFERENCES "ProfessionalProfile"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_clinicId_serviceId_fkey" FOREIGN KEY ("clinicId", "serviceId") REFERENCES "Service"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_protocolUpdatedById_fkey" FOREIGN KEY ("protocolUpdatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- O que não foi preenchido é vazio, e não um texto em branco.
ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_texts"
    CHECK (btrim("displayName") <> '' AND btrim("specialty") <> '' AND btrim("council") <> '');
ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_color"
    CHECK ("color" ~ '^#[0-9A-F]{6}$');

-- As horas têm sempre 5 letras: a ordem do texto é a do relógio.
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_weekday"
    CHECK ("weekday" BETWEEN 1 AND 7);
ALTER TABLE "WorkSchedule" ADD CONSTRAINT "WorkSchedule_times"
    CHECK ("opensAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND "closesAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND "opensAt" COLLATE "C" < "closesAt" COLLATE "C");

ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_limits"
    CHECK ("priceCents" BETWEEN 0 AND 9999999 AND "durationMinutes" BETWEEN 5 AND 720);
-- A versão própria anda sempre com a data e com o protocolo conferido.
ALTER TABLE "ProfessionalService" ADD CONSTRAINT "ProfessionalService_protocol"
    CHECK (num_nonnulls("protocolSteps", "protocolUpdatedAt", "protocolSeenSteps") IN (0, 3)
       AND ("protocolSteps" IS NOT NULL OR "protocolUpdatedById" IS NULL)
       AND (jsonb_typeof("protocolSteps") = 'array') IS NOT FALSE
       AND (jsonb_typeof("protocolSeenSteps") = 'array') IS NOT FALSE
       AND CASE WHEN jsonb_typeof("protocolSteps") = 'array'
                THEN jsonb_array_length("protocolSteps") BETWEEN 1 AND 50 END
       AND CASE WHEN jsonb_typeof("protocolSeenSteps") = 'array'
                THEN jsonb_array_length("protocolSeenSteps") BETWEEN 1 AND 50 END);

-- ---------------------------------------------------------------------------
-- Quem já tem agenda ganha o perfil: a grade vazia, fora do link e sem serviços.
-- As cores seguem a ordem de entrada na clínica, e só se repetem depois da sexta
-- ---------------------------------------------------------------------------
INSERT INTO "ProfessionalProfile" ("id", "clinicId", "memberId", "displayName", "color", "updatedAt")
SELECT gen_random_uuid()::text, m."clinicId", m."id", u."name",
       (ARRAY['#D6457A', '#1976D2', '#7C5CC4', '#2E9E5B', '#E07B1F', '#475467'])
         [1 + (row_number() OVER (PARTITION BY m."clinicId" ORDER BY m."joinedAt", m."id") - 1) % 6],
       timezone('UTC', now())
  FROM "ClinicMember" m
  JOIN "User" u ON u."id" = m."userId"
 WHERE m."isActive"
   AND (m."role" = 'PROFESSIONAL' OR (m."role" = 'OWNER' AND m."alsoAttends"));

SELECT public.enable_rls('"ProfessionalProfile"', 'C');
SELECT public.enable_rls('"WorkSchedule"', 'C');
SELECT public.enable_rls('"ProfessionalService"', 'C');

-- As configurações da clínica: os dados, o logo, os horários, os feriados, os
-- parâmetros e as trocas do nome no link. E a foto da conta.

CREATE TYPE "ClinicDocumentType" AS ENUM ('CPF', 'CNPJ');
CREATE TYPE "StoredFileKind" AS ENUM ('LOGO');
CREATE TYPE "ClinicClosureKind" AS ENUM ('NATIONAL_HOLIDAY', 'LOCAL_HOLIDAY', 'RECESS');
CREATE TYPE "LocalHolidayScope" AS ENUM ('MUNICIPAL', 'STATE');

ALTER TABLE "User"
    ADD COLUMN "photoVersion" VARCHAR(36),
    ADD COLUMN "photoMimeType" VARCHAR(20),
    ADD COLUMN "photoSizeBytes" INTEGER;

ALTER TABLE "Clinic"
    ADD COLUMN "documentType" "ClinicDocumentType",
    ADD COLUMN "document" VARCHAR(14),
    ADD COLUMN "brandColor" VARCHAR(7) NOT NULL DEFAULT '#1976D2',
    ADD COLUMN "phone" VARCHAR(11),
    ADD COLUMN "postalCode" VARCHAR(8),
    ADD COLUMN "street" VARCHAR(160),
    ADD COLUMN "number" VARCHAR(20),
    ADD COLUMN "complement" VARCHAR(80),
    ADD COLUMN "district" VARCHAR(100),
    ADD COLUMN "city" VARCHAR(100),
    ADD COLUMN "state" VARCHAR(2),
    ADD COLUMN "logoFileId" TEXT,
    ADD COLUMN "storageUsedBytes" BIGINT NOT NULL DEFAULT 0;

CREATE TABLE "StoredFile" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "kind" "StoredFileKind" NOT NULL,
    "storageKey" VARCHAR(200) NOT NULL,
    "mimeType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "countsTowardQuota" BOOLEAN NOT NULL DEFAULT true,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoredFile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicSlugChange" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "fromSlug" VARCHAR(80) NOT NULL,
    "toSlug" VARCHAR(80) NOT NULL,
    "reservedUntil" TIMESTAMP(3) NOT NULL,
    "changedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicSlugChange_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicSettings" (
    "clinicId" TEXT NOT NULL,
    "arrivalAlertMinutes" INTEGER NOT NULL DEFAULT 15,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicSettings_pkey" PRIMARY KEY ("clinicId")
);

CREATE TABLE "BusinessHours" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "opensAt" VARCHAR(5) NOT NULL,
    "closesAt" VARCHAR(5) NOT NULL,

    CONSTRAINT "BusinessHours_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NationalHoliday" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" VARCHAR(80) NOT NULL,

    CONSTRAINT "NationalHoliday_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ClinicClosure" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "kind" "ClinicClosureKind" NOT NULL,
    "scope" "LocalHolidayScope",
    "name" VARCHAR(80) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isClosed" BOOLEAN NOT NULL DEFAULT true,
    "nationalHolidayId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClinicClosure_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Clinic_id_logoFileId_idx" ON "Clinic"("id", "logoFileId");
CREATE UNIQUE INDEX "StoredFile_storageKey_key" ON "StoredFile"("storageKey");
CREATE UNIQUE INDEX "StoredFile_clinicId_id_key" ON "StoredFile"("clinicId", "id");
CREATE INDEX "StoredFile_uploadedById_idx" ON "StoredFile"("uploadedById");
CREATE INDEX "ClinicSlugChange_clinicId_createdAt_idx" ON "ClinicSlugChange"("clinicId", "createdAt" DESC);
CREATE INDEX "ClinicSlugChange_fromSlug_idx" ON "ClinicSlugChange"("fromSlug");
CREATE INDEX "ClinicSlugChange_changedById_idx" ON "ClinicSlugChange"("changedById");
CREATE UNIQUE INDEX "BusinessHours_clinicId_weekday_opensAt_key" ON "BusinessHours"("clinicId", "weekday", "opensAt");
CREATE UNIQUE INDEX "NationalHoliday_date_key" ON "NationalHoliday"("date");
CREATE UNIQUE INDEX "ClinicClosure_clinicId_nationalHolidayId_key" ON "ClinicClosure"("clinicId", "nationalHolidayId");
CREATE INDEX "ClinicClosure_clinicId_endDate_idx" ON "ClinicClosure"("clinicId", "endDate");
CREATE INDEX "ClinicClosure_nationalHolidayId_idx" ON "ClinicClosure"("nationalHolidayId");

ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_id_logoFileId_fkey" FOREIGN KEY ("id", "logoFileId") REFERENCES "StoredFile"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicSlugChange" ADD CONSTRAINT "ClinicSlugChange_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicSlugChange" ADD CONSTRAINT "ClinicSlugChange_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicSettings" ADD CONSTRAINT "ClinicSettings_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BusinessHours" ADD CONSTRAINT "BusinessHours_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicClosure" ADD CONSTRAINT "ClinicClosure_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicClosure" ADD CONSTRAINT "ClinicClosure_nationalHolidayId_fkey" FOREIGN KEY ("nationalHolidayId") REFERENCES "NationalHoliday"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
ALTER TABLE "User" ADD CONSTRAINT "User_photo_whole"
    CHECK (num_nonnulls("photoVersion", "photoMimeType", "photoSizeBytes") IN (0, 3));

ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_document_whole"
    CHECK (("documentType" IS NULL) = ("document" IS NULL));
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_brand_color"
    CHECK ("brandColor" ~ '^#[0-9A-F]{6}$');
ALTER TABLE "Clinic" ADD CONSTRAINT "Clinic_storage_not_negative"
    CHECK ("storageUsedBytes" >= 0);

ALTER TABLE "StoredFile" ADD CONSTRAINT "StoredFile_has_size"
    CHECK ("sizeBytes" > 0);

ALTER TABLE "ClinicSettings" ADD CONSTRAINT "ClinicSettings_arrival_alert"
    CHECK ("arrivalAlertMinutes" BETWEEN 5 AND 60);

-- As horas têm sempre 5 letras: a ordem do texto é a do relógio.
ALTER TABLE "BusinessHours" ADD CONSTRAINT "BusinessHours_weekday"
    CHECK ("weekday" BETWEEN 1 AND 7);
ALTER TABLE "BusinessHours" ADD CONSTRAINT "BusinessHours_times"
    CHECK ("opensAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND "closesAt" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       AND "opensAt" COLLATE "C" < "closesAt" COLLATE "C");

-- Cada tipo tem os seus campos: o feriado nacional aponta para a lista, o local
-- diz se é municipal ou estadual, e só o recesso dura mais de um dia.
ALTER TABLE "ClinicClosure" ADD CONSTRAINT "ClinicClosure_kind_fields"
    CHECK (("kind" = 'NATIONAL_HOLIDAY') = ("nationalHolidayId" IS NOT NULL)
       AND ("kind" = 'LOCAL_HOLIDAY') = ("scope" IS NOT NULL)
       AND ("kind" = 'NATIONAL_HOLIDAY' OR "isClosed"));
ALTER TABLE "ClinicClosure" ADD CONSTRAINT "ClinicClosure_dates"
    CHECK ("endDate" >= "startDate" AND ("kind" = 'RECESS' OR "endDate" = "startDate"));

-- ---------------------------------------------------------------------------
-- Os feriados nacionais, de 2026 a 2036
-- ---------------------------------------------------------------------------
INSERT INTO "NationalHoliday" ("id", "date", "name")
SELECT gen_random_uuid()::text, make_date(y, h.month, h.day), h.name
  FROM generate_series(2026, 2036) AS y
 CROSS JOIN (VALUES
    (1, 1, 'Confraternização Universal'),
    (4, 21, 'Tiradentes'),
    (5, 1, 'Dia do Trabalho'),
    (9, 7, 'Independência do Brasil'),
    (10, 12, 'Nossa Senhora Aparecida'),
    (11, 2, 'Finados'),
    (11, 15, 'Proclamação da República'),
    (11, 20, 'Dia da Consciência Negra'),
    (12, 25, 'Natal')
 ) AS h(month, day, name);

-- Dois dias antes da Páscoa de cada ano.
INSERT INTO "NationalHoliday" ("id", "date", "name")
SELECT gen_random_uuid()::text, d::date, 'Sexta-feira Santa'
  FROM unnest(ARRAY[
    '2026-04-03', '2027-03-26', '2028-04-14', '2029-03-30', '2030-04-19', '2031-04-11',
    '2032-03-26', '2033-04-15', '2034-04-07', '2035-03-23', '2036-04-11'
  ]) AS d;

-- ---------------------------------------------------------------------------
-- As clínicas que já existem começam como as novas: segunda a sexta, 8h às 18h
-- ---------------------------------------------------------------------------
INSERT INTO "ClinicSettings" ("clinicId", "updatedAt")
SELECT "id", timezone('UTC', now()) FROM "Clinic";

INSERT INTO "BusinessHours" ("id", "clinicId", "weekday", "opensAt", "closesAt")
SELECT gen_random_uuid()::text, c."id", w, '08:00', '18:00'
  FROM "Clinic" c CROSS JOIN generate_series(1, 5) AS w;

SELECT public.enable_rls('"StoredFile"', 'C');
SELECT public.enable_rls('"ClinicSlugChange"', 'CP');
SELECT public.enable_rls('"ClinicSettings"', 'C');
SELECT public.enable_rls('"BusinessHours"', 'C');
SELECT public.enable_rls('"NationalHoliday"', 'P');
SELECT public.enable_rls('"ClinicClosure"', 'C');

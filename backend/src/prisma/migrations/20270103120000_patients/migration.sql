-- Os pacientes da clínica, os responsáveis dos menores e as etiquetas livres.

CREATE TYPE "PatientsView" AS ENUM ('TABLE', 'PREVIEW');
CREATE TYPE "PatientSex" AS ENUM ('FEMALE', 'MALE', 'OTHER');
CREATE TYPE "PatientOrigin" AS ENUM ('INSTAGRAM', 'REFERRAL', 'GOOGLE', 'WALK_IN', 'ONLINE_BOOKING', 'OTHER');
CREATE TYPE "PatientCreation" AS ENUM ('QUICK', 'FULL');
CREATE TYPE "GuardianRelationship" AS ENUM ('MOTHER', 'FATHER', 'GRANDPARENT', 'LEGAL_GUARDIAN', 'OTHER');

ALTER TABLE "User" ADD COLUMN "patientsView" "PatientsView" NOT NULL DEFAULT 'TABLE';

CREATE TABLE "Patient" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "searchName" TEXT COLLATE "C" NOT NULL DEFAULT '',
    "phone" VARCHAR(11),
    "cpf" VARCHAR(11),
    "birthDate" DATE,
    "sex" "PatientSex",
    "email" VARCHAR(254),
    "zipCode" VARCHAR(8),
    "address" VARCHAR(200),
    "origin" "PatientOrigin",
    "referredByPatientId" TEXT,
    "referredByName" VARCHAR(120),
    "allergies" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "otherAllergies" VARCHAR(300),
    "contraindications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "notes" VARCHAR(2000),
    "noPromotions" BOOLEAN NOT NULL DEFAULT false,
    "noPromotionsAt" TIMESTAMP(3),
    "noPromotionsById" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deactivatedAt" TIMESTAMP(3),
    "createdVia" "PatientCreation" NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Patient_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientGuardian" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "cpf" VARCHAR(11) NOT NULL,
    "phone" VARCHAR(11) NOT NULL,
    "relationship" "GuardianRelationship" NOT NULL,
    "guardianPatientId" TEXT,
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientGuardian_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientTag" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "name" VARCHAR(30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PatientTag_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PatientTagAssignment" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PatientTagAssignment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Patient_clinicId_isActive_searchName_id_idx" ON "Patient"("clinicId", "isActive", "searchName", "id");
CREATE INDEX "Patient_clinicId_phone_idx" ON "Patient"("clinicId", "phone");
CREATE INDEX "Patient_clinicId_referredByPatientId_idx" ON "Patient"("clinicId", "referredByPatientId");
CREATE INDEX "Patient_noPromotionsById_idx" ON "Patient"("noPromotionsById");
CREATE INDEX "Patient_createdById_idx" ON "Patient"("createdById");
CREATE UNIQUE INDEX "Patient_clinicId_id_key" ON "Patient"("clinicId", "id");
CREATE UNIQUE INDEX "Patient_clinicId_number_key" ON "Patient"("clinicId", "number");
CREATE INDEX "PatientGuardian_clinicId_patientId_idx" ON "PatientGuardian"("clinicId", "patientId");
CREATE INDEX "PatientGuardian_clinicId_guardianPatientId_idx" ON "PatientGuardian"("clinicId", "guardianPatientId");
CREATE UNIQUE INDEX "PatientTag_clinicId_id_key" ON "PatientTag"("clinicId", "id");
CREATE INDEX "PatientTagAssignment_clinicId_tagId_idx" ON "PatientTagAssignment"("clinicId", "tagId");
CREATE UNIQUE INDEX "PatientTagAssignment_clinicId_patientId_tagId_key" ON "PatientTagAssignment"("clinicId", "patientId", "tagId");

ALTER TABLE "Patient" ADD CONSTRAINT "Patient_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_clinicId_referredByPatientId_fkey" FOREIGN KEY ("clinicId", "referredByPatientId") REFERENCES "Patient"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_noPromotionsById_fkey" FOREIGN KEY ("noPromotionsById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PatientGuardian" ADD CONSTRAINT "PatientGuardian_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientGuardian" ADD CONSTRAINT "PatientGuardian_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientGuardian" ADD CONSTRAINT "PatientGuardian_clinicId_guardianPatientId_fkey" FOREIGN KEY ("clinicId", "guardianPatientId") REFERENCES "Patient"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientTag" ADD CONSTRAINT "PatientTag_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientTagAssignment" ADD CONSTRAINT "PatientTagAssignment_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientTagAssignment" ADD CONSTRAINT "PatientTagAssignment_clinicId_patientId_fkey" FOREIGN KEY ("clinicId", "patientId") REFERENCES "Patient"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientTagAssignment" ADD CONSTRAINT "PatientTagAssignment_clinicId_tagId_fkey" FOREIGN KEY ("clinicId", "tagId") REFERENCES "PatientTag"("clinicId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- O nome da busca e da ordem. A coluna usa a ordem "C": a mesma em toda máquina.
CREATE FUNCTION public.patient_derived() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  NEW."searchName" := public.normalize_for_search(NEW."name");
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Patient_derived" BEFORE INSERT OR UPDATE ON "Patient"
  FOR EACH ROW EXECUTE FUNCTION public.patient_derived();

-- Conta também os inativos.
CREATE UNIQUE INDEX "Patient_cpf_unique"
    ON "Patient"("clinicId", "cpf") WHERE "cpf" IS NOT NULL;
CREATE UNIQUE INDEX "PatientGuardian_current_unique"
    ON "PatientGuardian"("clinicId", "patientId") WHERE "endedAt" IS NULL;
-- Não diferencia maiúsculas nem acentos.
CREATE UNIQUE INDEX "PatientTag_name_unique"
    ON "PatientTag"("clinicId", public.normalize_for_search("name"));

-- O que não foi preenchido é vazio, e não um texto em branco.
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_texts"
    CHECK (btrim("name") <> '' AND btrim("email") <> '' AND btrim("address") <> ''
       AND btrim("referredByName") <> '' AND btrim("otherAllergies") <> ''
       AND btrim("notes") <> '');
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_formats"
    CHECK ("number" >= 1
       AND "phone" ~ '^[1-9][1-9]9[0-9]{8}$'
       AND "cpf" ~ '^[0-9]{11}$'
       AND "zipCode" ~ '^[0-9]{8}$'
       AND "birthDate" >= DATE '1900-01-01');
-- Sem celular, só um menor: a data de nascimento precisa existir. O responsável
-- fica em outra tabela, e quem o confere é a API.
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_phone"
    CHECK ("phone" IS NOT NULL OR "birthDate" IS NOT NULL);
-- Quem indicou: um paciente ou um nome, e só com a origem "indicação".
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_referral"
    CHECK (num_nonnulls("referredByPatientId", "referredByName") <= 1
       AND ("origin" IS NOT DISTINCT FROM 'REFERRAL'
            OR num_nonnulls("referredByPatientId", "referredByName") = 0)
       AND "referredByPatientId" <> "id");
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_health"
    CHECK ("allergies" <@ ARRAY['NONE_KNOWN', 'LIDOCAINE', 'LATEX',
             'HYALURONIC_ACID', 'IODINE', 'DIPYRONE']::text[]
       AND ('NONE_KNOWN' <> ALL ("allergies")
            OR (cardinality("allergies") = 1 AND "otherAllergies" IS NULL))
       AND "contraindications" <@ ARRAY['PREGNANT_OR_NURSING', 'ANTICOAGULANT',
             'AUTOIMMUNE', 'RECURRENT_HERPES', 'PACEMAKER', 'DIABETES',
             'KELOID']::text[]);
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_promotions"
    CHECK ("noPromotions" = ("noPromotionsAt" IS NOT NULL)
       AND ("noPromotions" OR "noPromotionsById" IS NULL));
ALTER TABLE "Patient" ADD CONSTRAINT "Patient_active"
    CHECK ("isActive" = ("deactivatedAt" IS NULL));

ALTER TABLE "PatientGuardian" ADD CONSTRAINT "PatientGuardian_formats"
    CHECK (btrim("name") <> ''
       AND "cpf" ~ '^[0-9]{11}$'
       AND "phone" ~ '^[1-9][1-9]9[0-9]{8}$'
       AND "guardianPatientId" <> "patientId");
ALTER TABLE "PatientTag" ADD CONSTRAINT "PatientTag_has_name"
    CHECK (btrim("name") <> '');

-- ---------------------------------------------------------------------------
-- As clínicas que já existem ganham as 5 etiquetas
-- ---------------------------------------------------------------------------
INSERT INTO "PatientTag" ("id", "clinicId", "name", "updatedAt")
SELECT gen_random_uuid()::text, c."id", t."name", timezone('UTC', now())
  FROM "Clinic" c
 CROSS JOIN (VALUES
    ('VIP'),
    ('Harmonização'),
    ('Corporal'),
    ('Pós-operatório'),
    ('Primeira visita')
 ) AS t("name");

SELECT public.enable_rls('"Patient"', 'C');
SELECT public.enable_rls('"PatientGuardian"', 'C');
SELECT public.enable_rls('"PatientTag"', 'C');
SELECT public.enable_rls('"PatientTagAssignment"', 'C');

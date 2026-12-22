-- A auditoria da clínica e a da plataforma. Um registro gravado não muda nem
-- some: a única exceção é a anonimização dos dados pessoais de um paciente.

CREATE TYPE "AuditActorKind" AS ENUM ('USER', 'PATIENT_LINK', 'SYSTEM', 'SUPPORT');

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "actorKind" "AuditActorKind" NOT NULL,
    "actorUserId" TEXT,
    "supportAccessId" TEXT,
    "viewedAsUserId" TEXT,
    "action" VARCHAR(80) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "entityType" VARCHAR(60),
    "entityId" TEXT,
    "patientId" TEXT,
    "changes" JSONB,
    "personalChanges" JSONB,
    "details" JSONB,
    "ip" VARCHAR(64),
    "userAgent" VARCHAR(400),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PlatformAuditLog" (
    "id" TEXT NOT NULL,
    "actorUserId" TEXT,
    "action" VARCHAR(80) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "clinicId" TEXT,
    "targetType" VARCHAR(60),
    "targetId" TEXT,
    "reason" VARCHAR(1000),
    "changes" JSONB,
    "details" JSONB,
    "ip" VARCHAR(64),
    "userAgent" VARCHAR(400),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlatformAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_clinicId_createdAt_idx" ON "AuditLog"("clinicId", "createdAt" DESC);

CREATE INDEX "AuditLog_clinicId_actorUserId_createdAt_idx" ON "AuditLog"("clinicId", "actorUserId", "createdAt" DESC);

CREATE INDEX "AuditLog_clinicId_patientId_idx" ON "AuditLog"("clinicId", "patientId");

CREATE INDEX "PlatformAuditLog_createdAt_idx" ON "PlatformAuditLog"("createdAt" DESC);

CREATE INDEX "PlatformAuditLog_clinicId_createdAt_idx" ON "PlatformAuditLog"("clinicId", "createdAt" DESC);

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PlatformAuditLog" ADD CONSTRAINT "PlatformAuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Como a pessoa entrou: vai para o registro da clínica quando ela a abre.
ALTER TABLE "Session" ADD COLUMN "signInMethod" VARCHAR(20),
    ADD COLUMN "passwordFailures" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "codeFailures" INTEGER NOT NULL DEFAULT 0;

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Uma ação de pessoa diz de quem.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actor_is_known"
    CHECK ("actorKind" NOT IN ('USER', 'SUPPORT') OR "actorUserId" IS NOT NULL);
-- Dado pessoal sem o paciente não seria achado pela anonimização.
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_personal_has_patient"
    CHECK ("personalChanges" IS NULL OR "patientId" IS NOT NULL);

SELECT public.enable_rls('"AuditLog"', 'C');
SELECT public.enable_rls('"PlatformAuditLog"', 'PO');
SELECT public.make_insert_only('"AuditLog"');
SELECT public.make_insert_only('"PlatformAuditLog"');

-- ---------------------------------------------------------------------------
-- A exceção: anonimizar
-- ---------------------------------------------------------------------------
-- O gatilho deixa passar uma mudança só: na auditoria da clínica, trocar o
-- "personalChanges" por "[anonimizado]", com todo o resto igual. Vale até para
-- o superusuário.
CREATE OR REPLACE FUNCTION public.reject_update_delete() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'AuditLog' THEN
    IF to_jsonb(OLD) -> 'personalChanges' <> 'null'::jsonb
      AND to_jsonb(NEW) = jsonb_set(to_jsonb(OLD), '{personalChanges}', '"[anonimizado]"')
    THEN
      RETURN NEW;
    END IF;
  END IF;
  RAISE EXCEPTION 'A tabela "%" só aceita inclusão: % recusado.', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

-- O papel da API não tem UPDATE na tabela. A função roda com o do dono, só na
-- clínica do contexto, e devolve quantos registros mudou.
CREATE FUNCTION public.anonymize_audit_log(target_patient_id text) RETURNS integer
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = pg_catalog, pg_temp
  AS $$
DECLARE
  changed integer;
BEGIN
  UPDATE public."AuditLog"
     SET "personalChanges" = '"[anonimizado]"'
   WHERE "clinicId" = public.app_clinic_id()
     AND "patientId" = target_patient_id
     AND "personalChanges" IS NOT NULL
     AND "personalChanges" <> '"[anonimizado]"';
  GET DIAGNOSTICS changed = ROW_COUNT;
  RETURN changed;
END;
$$;

COMMENT ON FUNCTION public.anonymize_audit_log(text) IS
  'Anonimização: troca os dados pessoais do paciente na auditoria da clínica do contexto.';

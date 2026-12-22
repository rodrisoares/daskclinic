-- Os avisos do sino, o aparelho de cada sessão e o "não fui eu".

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "clinicId" TEXT,
    "kind" VARCHAR(60) NOT NULL,
    "category" VARCHAR(30) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "link" VARCHAR(300) NOT NULL,
    "screen" VARCHAR(80) NOT NULL,
    "isFixed" BOOLEAN NOT NULL DEFAULT false,
    "groupKey" TEXT,
    "readAt" TIMESTAMP(3),
    "snoozedUntil" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "bellAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "searchText" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Notification_userId_clinicId_createdAt_idx" ON "Notification"("userId", "clinicId", "createdAt" DESC);

CREATE INDEX "Notification_userId_clinicId_bellAt_idx" ON "Notification"("userId", "clinicId", "bellAt" DESC);

CREATE INDEX "Notification_clinicId_idx" ON "Notification"("clinicId");

CREATE INDEX "Notification_groupKey_idx" ON "Notification"("groupKey");

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Notification" ADD CONSTRAINT "Notification_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Session" ADD COLUMN "deviceIdHash" VARCHAR(64),
    ADD COLUMN "notMeTokenHash" VARCHAR(64),
    ADD COLUMN "notMeExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "Session_notMeTokenHash_key" ON "Session"("notMeTokenHash");

CREATE INDEX "Session_userId_deviceIdHash_idx" ON "Session"("userId", "deviceIdHash");

ALTER TABLE "User" ADD COLUMN "passwordLockedAt" TIMESTAMP(3);

-- ---------------------------------------------------------------------------
-- Regras que o Prisma não representa
-- ---------------------------------------------------------------------------
-- Um aviso fixo não é adiado nem removido, nem por engano da API.
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_fixed_stays"
    CHECK (NOT "isFixed" OR ("snoozedUntil" IS NULL AND "removedAt" IS NULL));

-- A ordem no sino e o texto da busca saem das outras colunas: a API não os
-- grava. Quem volta do adiamento entra no topo.
CREATE FUNCTION public.notification_derived() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  NEW."bellAt" := COALESCE(NEW."snoozedUntil", NEW."createdAt");
  NEW."searchText" := public.normalize_for_search(NEW."title" || ' ' || NEW."body");
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Notification_derived" BEFORE INSERT OR UPDATE ON "Notification"
  FOR EACH ROW EXECUTE FUNCTION public.notification_derived();

-- Diz à API de quem é o sino que mudou, quando a transação termina. Vai só o id
-- da pessoa, e as repetições da mesma transação viram um aviso só.
CREATE FUNCTION public.notification_changed() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  PERFORM pg_notify('notification_changed', COALESCE(NEW."userId", OLD."userId"));
  RETURN NULL;
END;
$$;

CREATE TRIGGER "Notification_changed" AFTER INSERT OR UPDATE OR DELETE ON "Notification"
  FOR EACH ROW EXECUTE FUNCTION public.notification_changed();

SELECT public.enable_rls('"Notification"', 'U');

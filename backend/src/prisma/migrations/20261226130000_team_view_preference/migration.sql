-- Como a pessoa prefere ver a lista de usuários: em cartões ou na tabela.

CREATE TYPE "ListView" AS ENUM ('CARDS', 'TABLE');

ALTER TABLE "User" ADD COLUMN "teamView" "ListView" NOT NULL DEFAULT 'CARDS';

import type { Prisma } from '@prisma/client';

/**
 * Os nomes como o banco os compara: sem acento, em minúsculas e com os espaços
 * juntados. Quem normaliza é o banco, para a conferência daqui e a dos índices
 * únicos serem sempre a mesma.
 */
export async function nameKeys(
  tx: Prisma.TransactionClient,
  names: string[],
): Promise<string[]> {
  const rows = await tx.$queryRaw<{ key: string }[]>`
    SELECT public.normalize_for_search(name) AS key
      FROM unnest(${names}::text[]) WITH ORDINALITY AS list(name, position)
     ORDER BY position`;
  return rows.map(({ key }) => key);
}

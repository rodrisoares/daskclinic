/** Um trecho do caminho que parece um id ou um token, e não um nome. */
function looksLikeId(segment: string): boolean {
  if (/^\d+$/.test(segment)) return true;
  if (segment.includes('.')) return false;
  return (
    (segment.length >= 8 && /\d/.test(segment)) ||
    (segment.length >= 20 && !segment.includes('-'))
  );
}

/**
 * O caminho de uma página do front com os ids e tokens trocados por `:id`. O
 * link de um orçamento ou de um convite não pode ficar num registro.
 */
export function maskPathIds(path: string): string {
  return path
    .split('/')
    .map((segment) => (looksLikeId(segment) ? ':id' : segment))
    .join('/');
}

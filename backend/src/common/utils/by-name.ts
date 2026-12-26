/** A ordem alfabética das telas: com os acentos no lugar, e o 2 antes do 10. */
export const byName =
  <T>(nameOf: (item: T) => string) =>
  (a: T, b: T): number =>
    nameOf(a).localeCompare(nameOf(b), 'pt-BR', { numeric: true });

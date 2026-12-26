/**
 * Um texto que o banco aceita, sem espaços nas pontas: sem o caractere nulo e
 * sem meio emoji, que sobra quando um campo corta o texto no limite.
 */
export const cleanText = (text: string): string =>
  text
    .replaceAll('\0', '')
    .replace(/\p{Surrogate}/gu, '')
    .trim();

const isFeminine = (name: string) => /^cl[ií]nica\b/i.test(name);

/** "da Clínica Modelo", mas "de Instituto Aurora": não se supõe o gênero. */
export const ofClinic = (name: string) =>
  isFeminine(name) ? `da ${name}` : `de ${name}`;

/** "na Clínica Modelo", mas "em Instituto Aurora". */
export const inClinic = (name: string) =>
  isFeminine(name) ? `na ${name}` : `em ${name}`;

/** Começo de frase: "A Clínica Modelo", mas "Instituto Aurora". */
export const theClinic = (name: string) =>
  isFeminine(name) ? `A ${name}` : name;

/** "Ana, Bia e Carla". */
export const joinNames = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

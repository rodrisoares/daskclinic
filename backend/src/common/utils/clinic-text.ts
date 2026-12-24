const isFeminine = (name: string) => /^cl[ií]nica\b/i.test(name);

/** "da Clínica Modelo", mas "de Instituto Aurora": não se supõe o gênero. */
export const ofClinic = (name: string) =>
  isFeminine(name) ? `da ${name}` : `de ${name}`;

/** "na Clínica Modelo", mas "em Instituto Aurora". */
export const inClinic = (name: string) =>
  isFeminine(name) ? `na ${name}` : `em ${name}`;

/** Depois de "para": "a Clínica Modelo", mas "Instituto Aurora". */
export const forClinic = (name: string) =>
  isFeminine(name) ? `a ${name}` : name;

/** "à Clínica Modelo", mas "a Instituto Aurora". */
export const toClinic = (name: string) =>
  isFeminine(name) ? `à ${name}` : `a ${name}`;

/** Depois de "criou": "a Clínica Modelo", mas "a clínica Instituto Aurora". */
export const namedClinic = (name: string) =>
  isFeminine(name) ? `a ${name}` : `a clínica ${name}`;

/** Começo de frase: "A Clínica Modelo", mas "Instituto Aurora". */
export const theClinic = (name: string) =>
  isFeminine(name) ? `A ${name}` : name;

/** "Ana, Bia e Carla". */
export const joinNames = (names: readonly string[]) =>
  names.length < 2
    ? names.join('')
    : `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;

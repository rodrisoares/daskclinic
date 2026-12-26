/** As 5 categorias de toda clínica, na ordem das telas. Só o nome muda. */
export const INITIAL_CATEGORIES = [
  { sortOrder: 1, name: 'Facial' },
  { sortOrder: 2, name: 'Corporal' },
  { sortOrder: 3, name: 'Injetáveis' },
  { sortOrder: 4, name: 'Capilar' },
  { sortOrder: 5, name: 'Outros' },
] as const;

/** A categoria dos injetáveis, pela ordem: a clínica pode mudar o nome. */
export const INJECTABLES = 3;

const GB = 1024 ** 3;

/** O espaço que vem com a primeira vaga, e com cada vaga a mais. */
export const FIRST_SEAT_BYTES = 2 * GB;
export const EXTRA_SEAT_BYTES = GB;

/** O espaço da clínica para arquivos. */
export const quotaBytes = (seats: number): number =>
  FIRST_SEAT_BYTES + EXTRA_SEAT_BYTES * (seats - 1);

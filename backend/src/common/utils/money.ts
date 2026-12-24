const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/** "R$ 148,60", com espaço comum: o texto vai em e-mails e avisos. */
export const reais = (cents: number): string =>
  BRL.format(cents / 100).replace(/\u00a0/g, ' ');

/** "1 vaga", "4 vagas". */
export const seatsText = (seats: number): string =>
  seats === 1 ? '1 vaga' : `${seats} vagas`;

/*
 * O cadastro em andamento. O que foi digitado fica só na memória da página, sem
 * a senha e o aceite, para quem volta a corrigir o e-mail. O comprovante fica
 * nesta aba, para o F5 não perder a tela do código.
 */

export interface SignupDraft {
  name: string;
  email: string;
  clinicName: string;
  seats: string;
  /** As vagas que vieram do site, para não voltarem por cima das digitadas. */
  askedSeats: string | null;
}

let draft: SignupDraft | null = null;

export const readSignupDraft = (): SignupDraft | null => draft;

const TICKET_KEY = 'daskclinic:signup-ticket';

export function readSignupTicket(): string | null {
  try {
    return window.sessionStorage.getItem(TICKET_KEY);
  } catch {
    return null;
  }
}

export function rememberSignup(ticket: string, typed: SignupDraft): void {
  draft = typed;
  try {
    window.sessionStorage.setItem(TICKET_KEY, ticket);
  } catch {
    // Com os dados do site bloqueados, o F5 volta ao cadastro.
  }
}

export function forgetSignup(): void {
  draft = null;
  try {
    window.sessionStorage.removeItem(TICKET_KEY);
  } catch {
    // Não há o que apagar.
  }
}

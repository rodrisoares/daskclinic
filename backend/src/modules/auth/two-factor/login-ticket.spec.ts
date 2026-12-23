import { advance, freezeClock } from '../../../test/auth/auth-app';
import {
  LoginTicketService,
  TICKET_MAX_ATTEMPTS,
  TICKET_TTL_MS,
} from './login-ticket.service';

const person = (userId: string) => ({
  userId,
  rememberMe: false,
  passwordTag: 'marca',
  passwordFailures: 0,
});

let service: LoginTicketService;
beforeEach(() => {
  freezeClock();
  service = new LoginTicketService();
});
afterEach(() => jest.useRealTimers());

it('o vale de uma pessoa não mexe no de outra', () => {
  const ana = service.issue(person('ana'));
  const bia = service.issue(person('bia'));
  expect(service.attempt(ana.ticket)?.userId).toBe('ana');
  expect(service.attempt(bia.ticket)?.userId).toBe('bia');
  expect(service.attempt('inventado')).toBeNull();
});

it('vence em 5 minutos, e um vale novo leva os vencidos embora', () => {
  const old = service.issue(person('ana'));
  advance(TICKET_TTL_MS);
  expect(service.attempt(old.ticket)).toBeNull();

  const other = service.issue(person('ana'));
  advance(TICKET_TTL_MS);
  service.issue(person('bia'));
  expect(service.attempt(other.ticket)).toBeNull();
});

it('acaba depois da última tentativa', () => {
  const { ticket } = service.issue(person('ana'));
  for (let left = TICKET_MAX_ATTEMPTS - 1; left >= 0; left -= 1) {
    expect(service.attempt(ticket)?.attemptsLeft).toBe(left);
  }
  expect(service.attempt(ticket)).toBeNull();
});

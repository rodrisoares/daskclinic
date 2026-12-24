import {
  editedByTeamEmail,
  emailChangeRequestedEmail,
} from '../../modules/auth/security-emails';
import { signupCodeEmail } from '../../modules/auth/signup/signup-emails';
import type { EmailToSend } from '../../modules/email/email.service';
import {
  inviteEmail,
  inviteNewsEmail,
  reactivatedEmail,
  roleChangedText,
} from '../../modules/team/team-texts';

jest.mock('../../config/auth-config', () => ({
  authConfig: () => ({ appUrl: 'http://localhost' }),
}));

const NAME = 'Espaço Vitta';
const clinic = { name: NAME, timezone: 'America/Sao_Paulo' };
const expiresAt = new Date('2026-12-31T12:00:00Z');
const all = ({ content }: EmailToSend) =>
  [content.subject, content.headline, ...content.paragraphs].join(' | ');

it('os e-mails concordam com um nome que não começa com "Clínica"', () => {
  const texts = [
    all(
      inviteEmail({
        ...{ to: 'a@b.c', inviter: 'Ana', clinic, expiresAt, token: 't' },
        role: 'RECEPTION',
      }),
    ),
    all(inviteNewsEmail('a@b.c', { title: 'Convite aceito', body: '' }, NAME)),
    all(reactivatedEmail('a@b.c', NAME)),
    all(signupCodeEmail('a@b.c', NAME, '123456', 't')),
    all(emailChangeRequestedEmail('a@b.c', { name: 'Ana', clinic }, 't')),
    all(editedByTeamEmail('a@b.c', { name: 'Ana', clinic }, 'o seu nome')),
    roleChangedText('RECEPTION', NAME).body,
  ];
  for (const text of texts) {
    expect(text).toContain(NAME);
    expect(text).not.toMatch(/(para a|\bna|\bda|à|pela) Espaço/i);
  }
});

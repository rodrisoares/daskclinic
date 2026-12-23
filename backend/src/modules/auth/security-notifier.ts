import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { inBackground } from '../../common/utils/in-background';
import {
  DEFAULT_TIME_ZONE,
  shortDateTime,
} from '../../common/utils/zoned-time';
import { type EmailToSend, EmailService } from '../email/email.service';
import type { NewNotification } from '../notifications/notification-types';
import { NotificationsService } from '../notifications/notifications.service';
import type { AccountPerson, ClientInfo } from './auth-types';
import {
  emailChangedEmail,
  newDeviceEmail,
  securityEmail,
  type SecurityNotice,
} from './security-emails';
import { type BellNotice, securityBellText } from './security-bell';

/**
 * Os avisos de segurança: um e-mail e um aviso fixo no sino, sem segurar a
 * resposta. Um não espera pelo outro: com o e-mail fora do ar, o sino avisa.
 */
@Injectable()
export class SecurityNotifier {
  private readonly logger = new Logger(SecurityNotifier.name);

  constructor(
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  notify(
    notice: SecurityNotice,
    person: AccountPerson,
    client: ClientInfo,
  ): void {
    this.send(securityEmail(notice, person.email, client));
    this.ring(notice, person, client);
  }

  /** Uma entrada por um navegador novo, com o link "não fui eu" no e-mail. */
  newDevice(person: AccountPerson, client: ClientInfo, token: string): void {
    this.send(newDeviceEmail(person.email, client, token));
    this.ring('new-device', person, client);
  }

  /** O e-mail vai para o endereço antigo, que é o da `person`. */
  emailChanged(person: AccountPerson, client: ClientInfo, token: string): void {
    this.send(emailChangedEmail(person.email, client, token));
    this.ring('email-changed', person, client);
  }

  /** O que a equipe da clínica mudou na conta: o sino repete o e-mail. */
  changedByTeam(
    person: AccountPerson,
    kind: 'account_edited' | 'email_change_requested',
    email: EmailToSend,
  ): void {
    this.send(email);
    this.ringAll(person, kind, () => email.content.paragraphs[0]);
  }

  send(email: EmailToSend): void {
    inBackground(this.logger, `e-mail ${email.template}`, () =>
      this.email.send(email),
    );
  }

  private ring(
    notice: BellNotice,
    person: AccountPerson,
    client: ClientInfo,
  ): void {
    const now = new Date();
    this.ringAll(person, notice.replaceAll('-', '_'), (timeZone) =>
      securityBellText(notice, client, shortDateTime(now, timeZone)),
    );
  }

  private ringAll(
    person: AccountPerson,
    kind: string,
    bodyIn: (timeZone: string) => string,
  ): void {
    const groupKey = randomUUID();
    const build = (
      clinicId: string | null,
      timeZone: string,
      root: string,
    ): NewNotification => ({
      clinicId,
      kind: `security.${kind}`,
      category: 'security',
      title: 'Segurança',
      body: bodyIn(timeZone),
      link: `${root}/meu-perfil`,
      screen: 'Meu perfil',
      isFixed: true,
      groupKey,
    });
    // A conta é a mesma em todas as clínicas da pessoa: todas mostram o aviso.
    const notifications = person.memberships.map(({ clinic }) =>
      build(clinic.id, clinic.timezone, '/app'),
    );
    if (person.platformRole) {
      notifications.push(build(null, DEFAULT_TIME_ZONE, '/plataforma'));
    }
    inBackground(this.logger, `aviso ${kind} no sino`, () =>
      this.notifications.send(person.id, notifications),
    );
  }
}

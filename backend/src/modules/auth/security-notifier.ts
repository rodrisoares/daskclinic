import { Injectable, Logger } from '@nestjs/common';
import { inBackground } from '../../common/utils/in-background';
import { type EmailToSend, EmailService } from '../email/email.service';
import type { ClientInfo } from './auth-types';
import { securityEmail, type SecurityNotice } from './security-emails';

/** Manda os e-mails de acesso sem segurar a resposta. */
@Injectable()
export class SecurityNotifier {
  private readonly logger = new Logger(SecurityNotifier.name);

  constructor(private readonly email: EmailService) {}

  notify(notice: SecurityNotice, to: string, client: ClientInfo): void {
    this.send(securityEmail(notice, to, client));
  }

  send(email: EmailToSend): void {
    inBackground(this.logger, `e-mail ${email.template}`, () =>
      this.email.send(email),
    );
  }
}

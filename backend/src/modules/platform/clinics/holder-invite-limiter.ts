import { Injectable } from '@nestjs/common';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { SendLimiter } from '../../auth/send-limiter';
import { MAX_SENDS_PER_HOUR } from '../../team/invites.service';

/** Os envios do convite de quem vai ser titular, com o limite da equipe. */
@Injectable()
export class HolderInviteLimiter {
  private readonly limiter = new SendLimiter(MAX_SENDS_PER_HOUR);

  waitFor(email: string): number {
    return this.limiter.waitFor(email);
  }

  count(email: string): void {
    this.limiter.count(email);
  }

  check(email: string): void {
    const retryInSeconds = this.limiter.waitFor(email);
    if (retryInSeconds === 0) return;
    throw new DomainException({
      code: ErrorCode.RATE_LIMITED,
      message:
        this.limiter.fullFor(email) === null
          ? 'Este e-mail acabou de receber um convite. Espere um pouco para mandar outro.'
          : 'Este e-mail já recebeu 3 convites na última hora. Espere para mandar outro.',
      details: { retryInSeconds },
    });
  }
}

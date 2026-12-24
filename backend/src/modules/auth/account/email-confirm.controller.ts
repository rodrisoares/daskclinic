import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public } from '../../../common/access/access.decorators';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { ResetTokenDto } from '../auth.dto';
import type { ClientInfo } from '../auth-types';
import { Client } from '../current-auth.decorator';
import { EmailChangeService } from './email-change.service';

/** A página do link mandado ao e-mail novo, na troca pedida pelo suporte. */
@Controller('auth/email-confirm')
@Public()
@RateLimit({ name: 'email-confirm', limit: 20, windowSeconds: 60 })
export class EmailConfirmController {
  constructor(private readonly emails: EmailChangeService) {}

  /** Abrir o link ainda não muda nada. */
  @Post('preview')
  @HttpCode(200)
  preview(@Body() { token }: ResetTokenDto): Promise<{ newEmail: string }> {
    return this.emails.previewLink(token);
  }

  @Post()
  @HttpCode(204)
  confirm(
    @Body() { token }: ResetTokenDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.emails.confirmLink(token, client);
  }
}

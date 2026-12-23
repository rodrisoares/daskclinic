import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { LoggedIn, Public } from '../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import { Client, CurrentAuth } from '../auth/current-auth.decorator';
import type { LegalReader } from './legal-documents';
import { AcceptDocumentDto } from './legal.dto';
import {
  LegalService,
  type PendingDocumentView,
  type PublicDocumentView,
} from './legal.service';

/** Quem aceita, ou `null` para quem não precisa: a equipe da plataforma. */
function readerOf({ user, active, openedAt }: AuthSession): LegalReader | null {
  if (!active || user.platformRole) return null;
  return {
    userId: user.id,
    clinicId: active.clinic.id,
    isHolder: active.isHolder,
    openedAt,
  };
}

/** Os documentos da DaskClinic, para ler sem login e para aceitar. */
@Controller('legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Get('documents/:slug')
  @Public()
  document(@Param('slug') slug: string): Promise<PublicDocumentView> {
    return this.legal.published(slug);
  }

  @Get('pending')
  @LoggedIn('ACCEPT_LEGAL')
  async pending(
    @CurrentAuth() auth: AuthSession,
  ): Promise<PendingDocumentView[]> {
    const reader = readerOf(auth);
    return reader ? this.legal.pending(reader) : [];
  }

  @Post('acceptances')
  @HttpCode(204)
  @LoggedIn('ACCEPT_LEGAL')
  async accept(
    @CurrentAuth() auth: AuthSession,
    @Body() { versionId }: AcceptDocumentDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    const reader = readerOf(auth);
    if (reader) await this.legal.accept(reader, versionId, client);
  }
}

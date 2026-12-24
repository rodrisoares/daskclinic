import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { PlatformOnly } from '../../../common/access/access.decorators';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { Client, CurrentAuth } from '../../auth/current-auth.decorator';
import { RateLimit } from '../../rate-limit/rate-limit.guard';
import { PLATFORM_LIMIT } from '../platform-limit';
import { DocumentKindDto, SaveVersionDto } from './documents.dto';
import {
  type AcceptancesView,
  DocumentsService,
  type DocumentTextView,
  type DocumentView,
} from './documents.service';

/** Documentos legais: as versões e quem já aceitou. */
@Controller('platform/documents')
@PlatformOnly('SUPER_ADMIN')
@RateLimit(PLATFORM_LIMIT)
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  list(): Promise<DocumentView[]> {
    return this.documents.list();
  }

  @Get('versions/:id')
  text(@Param('id', ParseUUIDPipe) id: string): Promise<DocumentTextView> {
    return this.documents.text(id);
  }

  @Patch('versions/:id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveVersionDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<DocumentView[]> {
    await this.documents.update(auth, id, body, client);
    return this.documents.list();
  }

  @Get(':kind/acceptances')
  acceptances(@Param() { kind }: DocumentKindDto): Promise<AcceptancesView> {
    return this.documents.acceptances(kind);
  }

  @Post(':kind/versions')
  @HttpCode(200)
  async publish(
    @Param() { kind }: DocumentKindDto,
    @Body() body: SaveVersionDto,
    @CurrentAuth() auth: AuthSession,
    @Client() client: ClientInfo,
  ): Promise<DocumentView[]> {
    await this.documents.publish(auth, kind, body, client);
    return this.documents.list();
  }
}

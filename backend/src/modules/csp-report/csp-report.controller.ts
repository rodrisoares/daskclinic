import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Public } from '../../common/access/access.decorators';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { CspReportService } from './csp-report.service';

/**
 * Recebe os avisos de CSP que o navegador manda sozinho, sem login. Responde
 * 204 mesmo a um aviso que não serve: quem lê a resposta é o navegador.
 */
@Public({ anyOrigin: true })
@Controller('csp-report')
export class CspReportController {
  constructor(private readonly reports: CspReportService) {}

  @Post()
  @HttpCode(204)
  @RateLimit({ name: 'csp-report', limit: 60, windowSeconds: 60 })
  async report(@Body() body: unknown): Promise<void> {
    await this.reports.record(body);
  }
}

import { Module } from '@nestjs/common';
import { CspReportController } from './csp-report.controller';
import { CspReportService } from './csp-report.service';

/** Os avisos de CSP do navegador (`POST /api/csp-report`). */
@Module({
  controllers: [CspReportController],
  providers: [CspReportService],
})
export class CspReportModule {}

import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/access/access.decorators';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { type HealthReport, HealthService } from './health.service';

/**
 * A saúde da API, para a hospedagem e a tela de saúde do sistema:
 * - `GET /api/health` (prontidão): o banco responde e a memória está abaixo
 *   do teto. Com algum dos dois fora, 503 no formato comum de erro, com a
 *   situação de cada um em `details`;
 * - `GET /api/health/live` (vida): o processo responde, sem tocar no banco,
 *   para a hospedagem não reiniciar a API quando quem caiu foi o banco.
 */
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async check(): Promise<HealthReport> {
    const report = await this.health.report();
    if (report.status === 'ok') return report;
    throw new DomainException({
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message:
        report.checks.database.status === 'down'
          ? 'A API está no ar, mas o banco de dados não respondeu.'
          : 'A API está com a memória acima do limite.',
      details: report,
    });
  }

  @Get('live')
  live(): { status: 'ok'; uptimeSeconds: number } {
    return { status: 'ok', uptimeSeconds: Math.round(process.uptime()) };
  }
}

import { Controller, Get } from '@nestjs/common';
import { Public } from '../../common/access/access.decorators';
import { type CheckStatus, HealthService } from './health.service';

/**
 * A consulta leve que o front faz para saber se a API está no ar. Responde
 * 200 sempre que o processo responde, e o `db` diz se o banco respondeu:
 * assim o front separa "fora do ar" de "com problema".
 */
@Public()
@Controller('ping')
export class PingController {
  constructor(private readonly health: HealthService) {}

  @Get()
  async ping(): Promise<{ ok: true; db: CheckStatus; timestamp: string }> {
    return {
      ok: true,
      db: await this.health.database(),
      timestamp: new Date().toISOString(),
    };
  }
}

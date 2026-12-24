import { Injectable } from '@nestjs/common';
import { PriceChangesService } from '../prices/price-changes.service';
import type { ScheduledTask } from './task';

/**
 * A troca de preço das clínicas que já existem, na data de cada uma. Os avisos
 * saem na hora: aqui vai o que falhou.
 */
@Injectable()
export class PriceChangeTask implements ScheduledTask {
  readonly name = 'price-change';
  readonly schedule = { every: 'hour' } as const;

  constructor(private readonly changes: PriceChangesService) {}

  async run(now: Date) {
    const scheduled = await this.changes.schedule(now);
    const notices = await this.changes.notify();
    const applied = await this.changes.apply(now);
    return { scheduled, notices, applied };
  }
}

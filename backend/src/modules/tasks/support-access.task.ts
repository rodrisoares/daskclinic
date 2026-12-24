import { Injectable } from '@nestjs/common';
import { SupportAccessStore } from '../support-access/support-access.store';
import type { ScheduledTask } from './task';

/** Termina, e avisa, os acessos de suporte que ficaram abertos sem ninguém. */
@Injectable()
export class SupportAccessTask implements ScheduledTask {
  readonly name = 'support-access';
  readonly schedule = { every: 'minute' } as const;

  constructor(private readonly store: SupportAccessStore) {}

  async run(now: Date) {
    return { ended: await this.store.sweep(now) };
  }
}

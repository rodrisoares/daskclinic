import {
  Injectable,
  type MessageEvent,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  auditTime,
  filter,
  finalize,
  interval,
  map,
  merge,
  type Observable,
  Subject,
  takeUntil,
  timer,
} from 'rxjs';
import { NotificationListener } from './notification-listener';

/** Um sinal de vida: um proxy derruba a conexão parada. */
export const PING_EVERY_MS = 25_000;
/** O navegador reabre a conexão, e a sessão é conferida de novo. */
export const STREAM_TTL_MS = 10 * 60_000;
/** Uma rajada de mudanças vira um aviso só. */
export const BURST_MS = 300;
const RECONNECT_MS = 10_000;

/**
 * O sino ao vivo (SSE). `status` diz se o banco está sendo escutado, `changed`
 * que o sino mudou. Nada do aviso passa por aqui.
 */
@Injectable()
export class NotificationsStreamService implements OnModuleDestroy {
  private readonly shutdown = new Subject<void>();
  /** Quantas conexões estão abertas. */
  open = 0;

  constructor(private readonly listener: NotificationListener) {}

  stream(userId: string): Observable<MessageEvent> {
    this.listener.start();
    this.open += 1;
    return merge(
      this.listener.live.pipe(
        map((live) => ({
          type: 'status',
          data: { live },
          retry: RECONNECT_MS,
        })),
      ),
      this.listener.changes.pipe(
        filter((changed) => changed === userId),
        auditTime(BURST_MS),
        map(() => ({ type: 'changed', data: {} })),
      ),
      interval(PING_EVERY_MS).pipe(map(() => ({ type: 'ping', data: {} }))),
    ).pipe(
      takeUntil(merge(timer(STREAM_TTL_MS), this.shutdown)),
      finalize(() => {
        this.open -= 1;
      }),
    );
  }

  /** Antes de a API fechar a porta: uma conexão aberta a seguraria. */
  onModuleDestroy(): void {
    this.shutdown.next();
  }
}

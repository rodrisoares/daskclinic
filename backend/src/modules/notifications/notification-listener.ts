import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Client } from 'pg';
import { BehaviorSubject, Subject } from 'rxjs';
import { requireDatabaseUrl } from '../../prisma/prisma.service';

/** O canal do gatilho da tabela, com o id da pessoa. */
export const NOTIFICATION_CHANNEL = 'notification_changed';
const CONNECT_TIMEOUT_MS = 10_000;
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 60_000;

/**
 * Escuta o banco, numa conexão própria, e diz de quem é o sino que mudou. Assim
 * chega toda mudança, venha ela de um pedido, de uma tarefa agendada ou de
 * outra cópia da API. A conexão abre com o primeiro sino e é refeita se cair.
 */
@Injectable()
export class NotificationListener implements OnApplicationShutdown {
  private readonly logger = new Logger(NotificationListener.name);
  /** O id da pessoa, a cada mudança. */
  readonly changes = new Subject<string>();
  /** Se o banco está sendo escutado agora. */
  readonly live = new BehaviorSubject(false);
  private client: Client | null = null;
  private retry: NodeJS.Timeout | null = null;
  private retryDelayMs = FIRST_RETRY_MS;
  private stopped = false;

  start(): void {
    if (this.client || this.retry || this.stopped) return;
    void this.connect();
  }

  private async connect(): Promise<void> {
    const client = new Client({
      connectionString: requireDatabaseUrl(),
      connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    });
    this.client = client;
    client.on('notification', ({ payload }) => {
      if (payload) this.changes.next(payload);
    });
    // O `error` e o `end` chegam juntos quando a conexão cai: vale o primeiro.
    client.on('error', () => this.lost(client));
    client.on('end', () => this.lost(client));
    try {
      await client.connect();
      await client.query(`LISTEN ${NOTIFICATION_CHANNEL}`);
      if (this.client !== client) return;
      this.retryDelayMs = FIRST_RETRY_MS;
      this.live.next(true);
    } catch {
      this.lost(client);
    }
  }

  private lost(client: Client): void {
    if (this.client !== client) return;
    this.client = null;
    // Pode já ter fechado.
    client.end().catch(() => undefined);
    if (this.stopped) return;
    // Sem o texto do erro: ele pode trazer o endereço do banco.
    this.logger.warn('Avisos em tempo real fora do ar. Tentando de novo.');
    this.live.next(false);
    this.retry = setTimeout(() => {
      this.retry = null;
      this.start();
    }, this.retryDelayMs).unref();
    this.retryDelayMs = Math.min(this.retryDelayMs * 2, MAX_RETRY_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopped = true;
    if (this.retry) clearTimeout(this.retry);
    const { client } = this;
    this.client = null;
    await client?.end().catch(() => undefined);
  }
}

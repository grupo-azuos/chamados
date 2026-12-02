import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { filter, map, type Observable, Subject } from 'rxjs';

import { type Env } from '../../../lib/config/env.schema';
import { ENV } from '../../../lib/config/env.token';
import { type ListenClient, openListenClient } from '../../../lib/db/listen-client.util';

/** O canal do Postgres que o gatilho da migration `0049` avisa a cada notificação gravada. */
export const NOTIFICATIONS_CHANNEL = 'notifications';

/** Espera antes de reconectar o ouvinte — e o teto, se o banco continuar fora. */
const RECONNECT_MS = [1_000, 5_000, 30_000];

type StreamEnv = Pick<Env, 'NODE_ENV' | 'DATABASE_URL' | 'DATABASE_SSL_CA'>;

/**
 * QUEM AVISA A TELA, NA HORA — ouve o canal do Postgres e repassa para quem está conectado. É o
 * mesmo ouvinte do Paralegal.
 *
 * Cada réplica tem UMA conexão só para ouvir (o `LISTEN` prende a conexão; não pode ser do
 * pool). A notificação é gravada por qualquer réplica — ou pelo worker das rotinas —, e o
 * `pg_notify` chega a todas: quem está com o sistema aberto em qualquer uma recebe.
 *
 * O aviso leva só o id da pessoa — a tela busca o que mudou pela rota de sempre, com as regras de
 * sempre. Ouvinte caído não perde nada: a tela ainda se relê a cada minuto, e a próxima abertura
 * do sininho lê do banco.
 */
@Injectable()
export class NotificationStreamService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationStreamService.name);
  private readonly arrivals = new Subject<string>();
  private client: ListenClient | null = null;
  private attempts = 0;
  private isClosing = false;

  constructor(@Inject(ENV) private readonly env: StreamEnv) {}

  onModuleInit(): void {
    /* Nos testes não há banco para ouvir — e uma conexão presa seguraria o processo aberto. */
    if (this.env.NODE_ENV === 'test') return;
    void this.listen();
  }

  async onApplicationShutdown(): Promise<void> {
    this.isClosing = true;
    this.arrivals.complete();
    await this.client?.end().catch(() => undefined);
  }

  /** O fluxo de uma pessoa: um sinal a cada notificação nova dela. */
  streamFor(recipientId: string): Observable<{ type: 'notification' }> {
    return this.arrivals.pipe(
      filter((id) => id === recipientId),
      map(() => ({ type: 'notification' as const })),
    );
  }

  /** O sinal de uma chegada. O ouvinte chama a cada aviso do banco; o teste chama direto. */
  announce(recipientId: string): void {
    this.arrivals.next(recipientId);
  }

  private async listen(): Promise<void> {
    const client = openListenClient(this.env.DATABASE_URL, this.env.DATABASE_SSL_CA);
    client.on('notification', (message) => {
      if (message.channel === NOTIFICATIONS_CHANNEL && message.payload) {
        this.announce(message.payload);
      }
    });
    client.on('error', (error) => this.retry(client, error));

    try {
      await client.connect();
      await client.query(`LISTEN ${NOTIFICATIONS_CHANNEL}`);
      this.client = client;
      this.attempts = 0;
    } catch (error) {
      this.retry(client, error);
    }
  }

  private retry(client: ListenClient, error: unknown): void {
    void client.end().catch(() => undefined);
    if (this.isClosing) return;
    const delay = RECONNECT_MS[Math.min(this.attempts, RECONNECT_MS.length - 1)] ?? 30_000;
    this.attempts += 1;
    this.logger.warn(
      `Notification listener down, retrying in ${delay} ms: ${error instanceof Error ? error.message : String(error)}`,
    );
    setTimeout(() => void this.listen(), delay).unref();
  }
}

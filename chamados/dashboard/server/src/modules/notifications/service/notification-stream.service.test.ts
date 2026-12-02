import { firstValueFrom, take, toArray } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

const pg = vi.hoisted(() => {
  const instances: FakeClient[] = [];
  class FakeClient {
    handlers = new Map<string, (value: unknown) => void>();
    connect = vi.fn().mockResolvedValue(undefined);
    query = vi.fn().mockResolvedValue(undefined);
    end = vi.fn().mockResolvedValue(undefined);
    constructor() {
      instances.push(this);
    }
    on(event: string, handler: (value: unknown) => void) {
      this.handlers.set(event, handler);
    }
  }

  return { instances, FakeClient };
});

vi.mock('../../../lib/db/listen-client.util', () => ({
  openListenClient: () => new pg.FakeClient(),
}));

import { NOTIFICATIONS_CHANNEL, NotificationStreamService } from './notification-stream.service';

const env = (NODE_ENV: 'test' | 'production') => ({
  NODE_ENV,
  DATABASE_URL: 'postgres://u:p@banco.exemplo:5432/chamados',
  DATABASE_SSL_CA: undefined,
});

afterEach(() => {
  pg.instances.length = 0;
  vi.useRealTimers();
});

describe('NotificationStreamService', () => {
  // feliz
  it('delivers each person only the signal of their own notifications', async () => {
    const stream = new NotificationStreamService(env('test'));
    const received = firstValueFrom(stream.streamFor('ana').pipe(take(2), toArray()));

    stream.announce('ana');
    stream.announce('bia');
    stream.announce('ana');

    await expect(received).resolves.toEqual([{ type: 'notification' }, { type: 'notification' }]);
  });

  // feliz
  it('listens to the database channel and turns each warning into the signal of that person', async () => {
    const stream = new NotificationStreamService(env('production'));
    const received = firstValueFrom(stream.streamFor('ana').pipe(take(1)));

    stream.onModuleInit();
    await vi.waitFor(() => expect(pg.instances[0]?.query).toHaveBeenCalled());
    const client = pg.instances[0]!;
    expect(client.query).toHaveBeenCalledWith(`LISTEN ${NOTIFICATIONS_CHANNEL}`);
    client.handlers.get('notification')?.({ channel: 'outro', payload: 'ana' });
    client.handlers.get('notification')?.({ channel: NOTIFICATIONS_CHANNEL, payload: 'ana' });

    await expect(received).resolves.toEqual({ type: 'notification' });
    await stream.onApplicationShutdown();
    expect(client.end).toHaveBeenCalled();
  });

  // triste
  it('does not open a listening database connection in tests', () => {
    new NotificationStreamService(env('test')).onModuleInit();

    expect(pg.instances).toHaveLength(0);
  });

  // triste
  it('reconnects after the database drops the listener', async () => {
    vi.useFakeTimers();
    const stream = new NotificationStreamService(env('production'));

    stream.onModuleInit();
    await vi.waitFor(() => expect(pg.instances[0]?.query).toHaveBeenCalled());
    pg.instances[0]!.handlers.get('error')?.(new Error('connection lost'));
    await vi.advanceTimersByTimeAsync(1_000);

    expect(pg.instances).toHaveLength(2);
    await stream.onApplicationShutdown();
  });
});

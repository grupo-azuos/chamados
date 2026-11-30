import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./http-client', () => ({
  apiRequest: vi.fn().mockResolvedValue(undefined),
  apiUrl: (path: string) => `/api/v1${path}`,
}));

const { apiRequest } = await import('./http-client');
const { notificationsApi } = await import('./notifications.api');

describe('notificationsApi', () => {
  beforeEach(() => vi.mocked(apiRequest).mockClear());

  // feliz
  /* Nenhuma rota leva o id da pessoa: são sempre as notificações de quem está logado. */
  it('reads the bell and marks read without saying whose notifications they are', async () => {
    await notificationsApi.inbox();
    await notificationsApi.markRead('n-1');
    await notificationsApi.markAllRead();

    expect(vi.mocked(apiRequest).mock.calls).toEqual([
      ['/notifications/inbox'],
      ['/notifications/n-1/read', { method: 'PATCH' }],
      ['/notifications/read-all', { method: 'POST' }],
    ]);
  });

  it('reads and saves what the system notifies', async () => {
    const input = {
      settings: [{ topic: 'ticket.opened' as const, isEnabled: false, severity: 'info' as const }],
    };

    await notificationsApi.settings();
    await notificationsApi.saveSettings(input);

    expect(vi.mocked(apiRequest).mock.calls).toEqual([
      ['/notifications/settings'],
      ['/notifications/settings', { method: 'PUT', body: input }],
    ]);
  });

  it('reads the history with the filters, marks several at once and knows the stream address', async () => {
    await notificationsApi.page({
      page: 2,
      pageSize: 20,
      status: 'unread',
      topic: 'ticket.closed',
    });
    await notificationsApi.markManyRead(['n-1', 'n-2']);

    expect(vi.mocked(apiRequest).mock.calls).toEqual([
      [
        '/notifications',
        {
          query: {
            page: 2,
            pageSize: 20,
            status: 'unread',
            severity: undefined,
            topic: 'ticket.closed',
            search: undefined,
            from: undefined,
            to: undefined,
          },
        },
      ],
      ['/notifications/read', { method: 'POST', body: { ids: ['n-1', 'n-2'] } }],
    ]);
    expect(notificationsApi.streamUrl()).toBe('/api/v1/notifications/stream');
  });

  // triste
  it('escapes an id that is not a plain id, so it cannot reach another route', async () => {
    await notificationsApi.markRead('../read-all');

    expect(vi.mocked(apiRequest).mock.calls[0]?.[0]).toBe('/notifications/..%2Fread-all/read');
  });
});

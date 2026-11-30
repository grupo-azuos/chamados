import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./http-client', () => ({ apiRequest: vi.fn().mockResolvedValue(undefined) }));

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

  // triste
  it('escapes an id that is not a plain id, so it cannot reach another route', async () => {
    await notificationsApi.markRead('../read-all');

    expect(vi.mocked(apiRequest).mock.calls[0]?.[0]).toBe('/notifications/..%2Fread-all/read');
  });
});

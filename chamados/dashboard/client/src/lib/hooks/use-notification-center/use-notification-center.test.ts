import { type Notification } from '@template/shared/schemas/notification.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-notification-center-harness.test.svelte';
import { type useNotificationCenterModel } from './use-notification-center.svelte';

type NotificationCenterModel = ReturnType<typeof useNotificationCenterModel>;

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/notifications.api', () => ({
  notificationsApi: { inbox: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
}));

const { goto } = await import('$app/navigation');
const { notificationsApi } = await import('$lib/api/notifications.api');

/* Notificação inventada. */
const ITEM: Notification = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  topic: 'ticket.assigned',
  severity: 'important',
  title: 'Chamado CH-0042 é seu',
  body: 'Impressora: não puxa papel.',
  action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
  createdAt: '2026-11-07T12:00:00.000Z',
  readAt: null,
};

async function mountModel(): Promise<NotificationCenterModel> {
  let model!: NotificationCenterModel;
  render(Harness, { props: { onReady: (ready: NotificationCenterModel) => (model = ready) } });
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

beforeEach(() => {
  vi.mocked(goto).mockReset();
  vi.mocked(notificationsApi.inbox)
    .mockReset()
    .mockResolvedValue({ items: [ITEM], unread: 4 });
  vi.mocked(notificationsApi.markRead)
    .mockReset()
    .mockResolvedValue({ ...ITEM, readAt: ITEM.createdAt });
  vi.mocked(notificationsApi.markAllRead).mockReset().mockResolvedValue({ updated: 4 });
});

describe('useNotificationCenterModel', () => {
  // feliz
  it('brings the unread of the logged-in person and how many there are', async () => {
    const model = await mountModel();

    expect(model.data).toEqual({ items: [ITEM], unread: 4 });
    expect(model.state.error).toBeNull();
  });

  it('marks as read and takes the person to the subject when a notification is opened', async () => {
    const model = await mountModel();

    model.actions.onOpen(ITEM);

    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith(ITEM.id));
    expect(goto).toHaveBeenCalledWith('/infra/tickets/42');
    /* Gravada a leitura, o sininho se relê. */
    await waitFor(() => expect(notificationsApi.inbox).toHaveBeenCalledTimes(2));
  });

  it('marks all as read at once', async () => {
    const model = await mountModel();

    model.actions.onMarkAllRead();

    await waitFor(() => expect(notificationsApi.markAllRead).toHaveBeenCalledOnce());
  });

  // triste
  it('does not mark again what was already read, nor navigate without a screen', async () => {
    const model = await mountModel();

    model.actions.onOpen({ ...ITEM, readAt: ITEM.createdAt, action: null });

    expect(notificationsApi.markRead).not.toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });

  it('says why the bell could not be read, with nothing unread to show', async () => {
    vi.mocked(notificationsApi.inbox).mockRejectedValue(new ApiError(503, 'Fora do ar agora.'));

    const model = await mountModel();

    expect(model.state.error).toBe('Fora do ar agora.');
    expect(model.data).toEqual({ items: [], unread: 0 });
  });
});

import { QueryClient } from '@tanstack/svelte-query';
import { type Notification } from '@template/shared/schemas/notification.schema';
import { render, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-notification-center-harness.test.svelte';
import {
  entryItemsOf,
  NOTIFICATION_TOAST_CLASSES,
  URGENT_TOAST_DURATION_MS,
  type useNotificationCenterModel,
} from './use-notification-center.svelte';

type NotificationCenterModel = ReturnType<typeof useNotificationCenterModel>;

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$lib/utils/notification-entry.util', () => ({
  isEntryDue: vi.fn(),
  markEntrySeen: vi.fn(),
  todayInBrasilia: () => '2026-11-07',
}));
vi.mock('$lib/api/notifications.api', () => ({
  notificationsApi: {
    inbox: vi.fn(),
    markRead: vi.fn(),
    markManyRead: vi.fn(),
    markAllRead: vi.fn(),
    streamUrl: () => '/api/v1/notifications/stream',
  },
}));

const { goto } = await import('$app/navigation');
const { toast } = await import('svelte-sonner');
const { isEntryDue, markEntrySeen } = await import('$lib/utils/notification-entry.util');
const { notificationsApi } = await import('$lib/api/notifications.api');

/* Notificações inventadas. */
function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: '0196f3e8-0000-7000-8000-00000000a001',
    topic: 'ticket.assigned',
    severity: 'important',
    title: 'Chamado CH-0042 é seu',
    body: 'Impressora: não puxa papel.',
    action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
    createdAt: '2026-11-07T12:00:00.000Z',
    readAt: null,
    ...overrides,
  };
}

const ITEM = notification();
const NORMAL = notification({ id: '0196f3e8-0000-7000-8000-00000000a002', severity: 'normal' });
const URGENT = notification({ id: '0196f3e8-0000-7000-8000-00000000a0ff', severity: 'urgent' });

/** Um `EventSource` de mentira: o teste manda o sinal que o servidor mandaria. */
class FakeEventSource {
  static last: FakeEventSource | null = null;
  listeners = new Map<string, () => void>();
  close = vi.fn();
  constructor(readonly url: string) {
    FakeEventSource.last = this;
  }
  addEventListener(type: string, listener: () => void) {
    this.listeners.set(type, listener);
  }
}

async function mountModel(): Promise<{ model: NotificationCenterModel; queryClient: QueryClient }> {
  let model!: NotificationCenterModel;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(Harness, {
    props: { queryClient, onReady: (ready: NotificationCenterModel) => (model = ready) },
  });
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return { model, queryClient };
}

beforeEach(() => {
  vi.stubGlobal('EventSource', FakeEventSource);
  vi.mocked(goto).mockReset();
  vi.mocked(toast).mockReset();
  vi.mocked(isEntryDue).mockReset().mockReturnValue(false);
  vi.mocked(markEntrySeen).mockReset();
  vi.mocked(notificationsApi.inbox)
    .mockReset()
    .mockResolvedValue({ items: [ITEM], unread: 4 });
  vi.mocked(notificationsApi.markRead)
    .mockReset()
    .mockResolvedValue({ ...ITEM, readAt: ITEM.createdAt });
  vi.mocked(notificationsApi.markManyRead).mockReset().mockResolvedValue({ updated: 2 });
  vi.mocked(notificationsApi.markAllRead).mockReset().mockResolvedValue({ updated: 4 });
});

afterEach(() => vi.unstubAllGlobals());

describe('entryItemsOf', () => {
  // feliz
  it('keeps the urgent and the important, the urgent first', () => {
    expect(entryItemsOf([NORMAL, ITEM, URGENT]).map((item) => item.id)).toEqual([
      URGENT.id,
      ITEM.id,
    ]);
  });

  // triste
  it('opens nothing for warnings and news only', () => {
    expect(entryItemsOf([NORMAL, notification({ severity: 'info' })])).toEqual([]);
  });
});

describe('useNotificationCenterModel', () => {
  // feliz
  it('brings the unread of the logged-in person and how many there are', async () => {
    const { model } = await mountModel();

    expect(model.data).toEqual({ items: [ITEM], unread: 4, dialogItems: [] });
    expect(model.state.error).toBeNull();
  });

  it('opens the entry dialog with the urgent and important, once per session and day', async () => {
    vi.mocked(isEntryDue).mockReturnValue(true);
    vi.mocked(notificationsApi.inbox).mockResolvedValue({ items: [NORMAL, ITEM], unread: 2 });

    const { model } = await mountModel();

    await waitFor(() => expect(model.state.isDialogOpen).toBe(true));
    expect(model.data.dialogItems).toEqual([ITEM]);
    expect(markEntrySeen).toHaveBeenCalledWith('u-ana', '2026-11-07');

    model.actions.onMarkRead([ITEM.id]);
    model.actions.onCloseDialog();
    await waitFor(() => expect(notificationsApi.markManyRead).toHaveBeenCalledWith([ITEM.id]));
    expect(model.state.isDialogOpen).toBe(false);
  });

  it('rereads the bell on every signal of the server, and pops a warning for what arrived', async () => {
    const { model } = await mountModel();
    expect(FakeEventSource.last?.url).toBe('/api/v1/notifications/stream');
    vi.mocked(notificationsApi.inbox).mockResolvedValue({ items: [URGENT, ITEM], unread: 5 });

    FakeEventSource.last?.listeners.get('notification')?.();

    await waitFor(() => expect(model.data.unread).toBe(5));
    expect(toast).toHaveBeenCalledOnce();
    expect(toast).toHaveBeenCalledWith(
      `Urgente · ${URGENT.title}`,
      expect.objectContaining({
        id: URGENT.id,
        classes: NOTIFICATION_TOAST_CLASSES,
        duration: URGENT_TOAST_DURATION_MS,
      }),
    );
    /* Com o sistema aberto, nem a urgente cobre o trabalho: é só o aviso; o diálogo é da entrada. */
    expect(model.state.isDialogOpen).toBe(false);
  });

  it('marks as read and takes the person to the subject, closing the dialog', async () => {
    const { model } = await mountModel();

    model.actions.onOpen(ITEM);

    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith(ITEM.id));
    expect(goto).toHaveBeenCalledWith('/infra/tickets/42');
  });

  it('marks all as read at once and leads to the history', async () => {
    const { model } = await mountModel();

    model.actions.onMarkAllRead();
    model.actions.onOpenHistory();

    await waitFor(() => expect(notificationsApi.markAllRead).toHaveBeenCalledOnce());
    expect(goto).toHaveBeenCalledWith('/profile?notifications=all');
  });

  // triste
  it('does not open the dialog again on the same day, nor pop warnings for what was already there', async () => {
    vi.mocked(notificationsApi.inbox).mockResolvedValue({ items: [URGENT], unread: 1 });

    const { model, queryClient } = await mountModel();
    await queryClient.invalidateQueries();

    expect(model.state.isDialogOpen).toBe(false);
    expect(toast).not.toHaveBeenCalled();
  });

  it('does not mark again what was already read, nor navigate without a screen', async () => {
    const { model } = await mountModel();

    model.actions.onOpen({ ...ITEM, readAt: ITEM.createdAt, action: null });
    model.actions.onMarkRead([]);

    expect(notificationsApi.markRead).not.toHaveBeenCalled();
    expect(notificationsApi.markManyRead).not.toHaveBeenCalled();
    expect(goto).not.toHaveBeenCalled();
  });

  it('says why the bell could not be read, with nothing unread to show', async () => {
    vi.mocked(notificationsApi.inbox).mockRejectedValue(new ApiError(503, 'Fora do ar agora.'));

    const { model } = await mountModel();

    expect(model.state.error).toBe('Fora do ar agora.');
    expect(model.data).toEqual({ items: [], unread: 0, dialogItems: [] });
  });

  it('closes the live connection when the shell goes away', async () => {
    await mountModel();
    const source = FakeEventSource.last;

    document.body.innerHTML = '';
    const { cleanup } = await import('@testing-library/svelte');
    cleanup();

    expect(source?.close).toHaveBeenCalled();
  });
});

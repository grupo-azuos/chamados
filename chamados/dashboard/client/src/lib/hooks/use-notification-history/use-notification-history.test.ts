import { type Notification } from '@template/shared/schemas/notification.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-notification-history-harness.test.svelte';
import {
  hasFiltersOf,
  NO_FILTERS,
  NOTIFICATION_PAGE_SIZE,
  PREVIEW_SIZE,
  type useNotificationHistoryModel,
} from './use-notification-history.svelte';

type NotificationHistoryModel = ReturnType<typeof useNotificationHistoryModel>;

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/notifications.api', () => ({
  notificationsApi: { page: vi.fn(), markRead: vi.fn(), markAllRead: vi.fn() },
}));

const { goto } = await import('$app/navigation');
const { notificationsApi } = await import('$lib/api/notifications.api');

/* Notificação inventada. */
const ITEM: Notification = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  topic: 'ticket.closed',
  severity: 'info',
  title: 'Chamado CH-0042 concluído',
  body: 'Ana Lima: troquei o rolete da impressora.',
  action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
  createdAt: '2026-11-07T12:00:00.000Z',
  readAt: null,
};

async function mountModel(startExpanded = false): Promise<NotificationHistoryModel> {
  let model!: NotificationHistoryModel;
  render(Harness, {
    props: { startExpanded, onReady: (ready: NotificationHistoryModel) => (model = ready) },
  });
  await waitFor(() => expect(model.state.isRecentLoading).toBe(false));

  return model;
}

beforeEach(() => {
  vi.mocked(goto).mockReset();
  vi.mocked(notificationsApi.page)
    .mockReset()
    .mockResolvedValue({ items: [ITEM], total: 31, page: 1, pageSize: 20 });
  vi.mocked(notificationsApi.markRead)
    .mockReset()
    .mockResolvedValue({ ...ITEM, readAt: ITEM.createdAt });
  vi.mocked(notificationsApi.markAllRead).mockReset().mockResolvedValue({ updated: 3 });
});

describe('hasFiltersOf', () => {
  // feliz
  it('sees a filter that differs from everything', () => {
    expect(hasFiltersOf({ ...NO_FILTERS, status: 'unread' })).toBe(true);
  });

  // triste
  it('sees no filter in the starting cut', () => {
    expect(hasFiltersOf(NO_FILTERS)).toBe(false);
  });
});

describe('useNotificationHistoryModel', () => {
  // feliz
  it('shows the latest ones and only asks for the whole list once expanded', async () => {
    const model = await mountModel();

    expect(model.data.recent).toEqual({ items: [ITEM], total: 31 });
    expect(notificationsApi.page).toHaveBeenCalledOnce();
    expect(notificationsApi.page).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: PREVIEW_SIZE, status: 'all' }),
    );

    model.actions.onExpand();

    await waitFor(() => expect(model.data.items).toEqual([ITEM]));
    expect(model.data.pagination).toEqual({ page: 1, pageSize: NOTIFICATION_PAGE_SIZE, total: 31 });
  });

  it('opens already expanded when the bell asked for the history', async () => {
    const model = await mountModel(true);

    await waitFor(() => expect(model.state.isExpanded).toBe(true));
    await waitFor(() => expect(model.data.items).toEqual([ITEM]));
  });

  it('goes back to the first page on a new filter, and lets the filters go on closing', async () => {
    const model = await mountModel(true);

    model.actions.onPageChange(2);
    await waitFor(() => expect(model.data.pagination.page).toBe(2));
    model.actions.onFiltersChange({ status: 'unread', topic: 'ticket.closed' });

    await waitFor(() =>
      expect(notificationsApi.page).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 1, status: 'unread', topic: 'ticket.closed' }),
      ),
    );
    expect(model.state.hasFilters).toBe(true);

    model.actions.onCollapse();
    await waitFor(() => expect(model.state.isExpanded).toBe(false));
    expect(model.data.filters).toEqual(NO_FILTERS);
  });

  it('marks as read when opening, takes the person to the subject, and marks all', async () => {
    const model = await mountModel();

    model.actions.onOpen(ITEM);
    model.actions.onMarkAllRead();

    await waitFor(() => expect(notificationsApi.markRead).toHaveBeenCalledWith(ITEM.id));
    expect(goto).toHaveBeenCalledWith('/support/tickets');
    await waitFor(() => expect(notificationsApi.markAllRead).toHaveBeenCalledOnce());
  });

  // triste
  it('clears the filters without closing the list', async () => {
    const model = await mountModel(true);

    model.actions.onFiltersChange({ search: 'impressora' });
    model.actions.onClearFilters();

    await waitFor(() => expect(model.state.hasFilters).toBe(false));
    expect(model.state.isExpanded).toBe(true);
  });

  it('says why the history could not be read', async () => {
    vi.mocked(notificationsApi.page).mockRejectedValue(new ApiError(503, 'Fora do ar agora.'));

    const model = await mountModel();

    expect(model.state.error).toBe('Fora do ar agora.');
    expect(model.data.recent).toEqual({ items: [], total: 0 });
  });
});

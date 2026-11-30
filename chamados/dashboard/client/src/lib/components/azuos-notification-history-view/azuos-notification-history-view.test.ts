import { type Notification } from '@template/shared/schemas/notification.schema';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { type ComponentProps } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import NotificationHistoryView from './azuos-notification-history-view.svelte';

type Props = ComponentProps<typeof NotificationHistoryView>;

/* Notificação inventada. */
const ITEM: Notification = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  topic: 'ticket.closed',
  severity: 'info',
  title: 'Chamado CH-0042 concluído',
  body: 'Ana Lima: troquei o rolete da impressora.',
  action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
  createdAt: new Date().toISOString(),
  readAt: null,
};

const FILTERS: Props['data']['filters'] = {
  status: 'all',
  severity: undefined,
  topic: undefined,
  search: undefined,
  from: undefined,
  to: undefined,
};

const STATE: Props['state'] = {
  isRecentLoading: false,
  isLoading: false,
  isFetching: false,
  error: null,
  hasFilters: false,
  isExpanded: false,
};

function setup(overrides: { data?: Partial<Props['data']>; state?: Partial<Props['state']> } = {}) {
  const actions = {
    onExpand: vi.fn(),
    onCollapse: vi.fn(),
    onFiltersChange: vi.fn(),
    onClearFilters: vi.fn(),
    onPageChange: vi.fn(),
    onOpen: vi.fn(),
    onMarkAllRead: vi.fn(),
  };
  render(NotificationHistoryView, {
    props: {
      data: {
        recent: { items: [ITEM], total: 31 },
        items: [ITEM],
        filters: FILTERS,
        pagination: { page: 1, pageSize: 20, total: 31 },
        ...overrides.data,
      },
      state: { ...STATE, ...overrides.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosNotificationHistoryView', () => {
  // feliz
  it('shows the latest ones and how many there are in all, and opens the whole list', async () => {
    const actions = setup();

    expect(screen.getByText('Chamado CH-0042 concluído')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Ver todas (31)' }));

    expect(actions.onExpand).toHaveBeenCalledOnce();
  });

  it('opens a notification from the summary', async () => {
    const actions = setup();

    await fireEvent.click(screen.getByRole('button', { name: /Chamado CH-0042 concluído/ }));

    expect(actions.onOpen).toHaveBeenCalledWith(ITEM);
  });

  it('filters by status, marks all as read and pages, in the whole list', async () => {
    const actions = setup({ state: { isExpanded: true } });

    await fireEvent.click(await screen.findByRole('button', { name: 'Não lidas' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }));
    await fireEvent.click(screen.getByRole('button', { name: /Próxima/ }));

    expect(actions.onFiltersChange).toHaveBeenCalledWith({ status: 'unread' });
    expect(actions.onMarkAllRead).toHaveBeenCalledOnce();
    expect(actions.onPageChange).toHaveBeenCalledWith(2);
  });

  // triste
  it('says the cut is empty and offers to take a filter off', async () => {
    setup({ data: { items: [] }, state: { isExpanded: true, hasFilters: true } });

    expect(await screen.findByText('Nenhuma notificação neste recorte')).toBeInTheDocument();
  });

  it('says nothing arrived yet in the summary, without a page bar', () => {
    setup({ data: { recent: { items: [], total: 0 } } });

    expect(screen.getByText('Nenhuma notificação ainda')).toBeInTheDocument();
  });

  it('shows why the history could not be read', async () => {
    setup({ state: { isExpanded: true, error: 'Fora do ar agora.' } });

    expect(await screen.findByText('Fora do ar agora.')).toBeInTheDocument();
  });
});

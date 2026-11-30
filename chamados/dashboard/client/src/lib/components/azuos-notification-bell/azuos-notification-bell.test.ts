import { type Notification } from '@template/shared/schemas/notification.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import NotificationBell, { BELL_VISIBLE } from './azuos-notification-bell.svelte';

/* Notificações inventadas. */
function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: '0196f3e8-0000-7000-8000-00000000a001',
    topic: 'ticket.opened',
    severity: 'important',
    title: 'Chamado CH-0042 aberto',
    body: 'Bia Costa — Impressora: não puxa papel.',
    action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
    createdAt: new Date().toISOString(),
    readAt: null,
    ...overrides,
  };
}

function setup(data: { items: Notification[]; unread: number }, state = {}) {
  const actions = { onOpen: vi.fn(), onMarkAllRead: vi.fn(), onOpenHistory: vi.fn() };
  render(NotificationBell, { props: { data, state, actions } });

  return actions;
}

describe('AzuosNotificationBell', () => {
  // feliz
  it('shows how many are unread and opens the one the person clicked', async () => {
    const item = notification();
    const actions = setup({ items: [item], unread: 1 });

    await userEvent.click(screen.getByRole('button', { name: 'Notificações: 1 não lida' }));
    await userEvent.click(await screen.findByRole('button', { name: /Chamado CH-0042 aberto/ }));

    expect(actions.onOpen).toHaveBeenCalledWith(item);
  });

  it('marks all as read from the header of the list', async () => {
    const actions = setup({ items: [notification()], unread: 3 });

    await userEvent.click(screen.getByRole('button', { name: /Notificações: 3 não lidas/ }));
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }));

    expect(actions.onMarkAllRead).toHaveBeenCalledOnce();
  });

  it('caps the badge at 99+ and the list at the visible lines, the urgent first', async () => {
    const items = Array.from({ length: BELL_VISIBLE + 2 }, (_, index) =>
      notification({
        id: `0196f3e8-0000-7000-8000-0000000000${10 + index}`,
        title: `Aviso ${index}`,
        severity: 'info',
      }),
    );
    items.push(
      notification({
        id: '0196f3e8-0000-7000-8000-0000000000ff',
        title: 'Urgente agora',
        severity: 'urgent',
      }),
    );
    setup({ items, unread: 140 });

    expect(screen.getByText('99+')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /140 não lidas/ }));
    const rows = await screen.findAllByRole('listitem');

    expect(rows).toHaveLength(BELL_VISIBLE);
    expect(rows[0]).toHaveTextContent('Urgente agora');
  });

  it('leads to the history, where the read ones and the filters are', async () => {
    const actions = setup({ items: [], unread: 0 });

    await userEvent.click(screen.getByRole('button', { name: 'Notificações' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ver o histórico' }));

    expect(actions.onOpenHistory).toHaveBeenCalledOnce();
  });

  // triste
  it('draws no badge and shows the sleeping Zuzu when nothing is new', async () => {
    setup({ items: [], unread: 0 });

    expect(screen.queryByText('0')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Notificações' }));

    expect(await screen.findByText('Nada novo por aqui.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).toBeNull();
  });

  it('says why the list could not be read, instead of an empty list', async () => {
    setup({ items: [], unread: 0 }, { error: 'Não consegui falar com o servidor.' });

    await userEvent.click(screen.getByRole('button', { name: 'Notificações' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não consegui falar com o servidor.',
    );
  });
});

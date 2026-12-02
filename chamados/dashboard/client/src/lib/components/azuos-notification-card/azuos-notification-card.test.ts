import { type Notification } from '@template/shared/schemas/notification.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import NotificationCard from './azuos-notification-card.svelte';

const NOW = new Date('2026-11-07T12:00:00.000Z');

/* Notificação inventada. */
const ITEM: Notification = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  topic: 'ticket.commented',
  severity: 'normal',
  title: 'Nova resposta no chamado CH-0039',
  body: 'Bia Costa: o cabo novo já chegou.',
  action: { label: 'Abrir o chamado', to: '/infra/tickets/39' },
  createdAt: '2026-11-07T11:55:00.000Z',
  readAt: null,
};

describe('AzuosNotificationCard', () => {
  // feliz
  it('shows the title, when it arrived, the text, the level and that it is unread', () => {
    render(NotificationCard, { props: { data: { notification: ITEM, now: NOW } } });

    expect(screen.getByText('Nova resposta no chamado CH-0039')).toBeInTheDocument();
    expect(screen.getByText('há 5 min')).toBeInTheDocument();
    expect(screen.getByText('Aviso')).toBeInTheDocument();
    expect(screen.getByText('Não lida')).toBeInTheDocument();
  });

  it('opens the notification when the whole line is clicked', async () => {
    const onOpen = vi.fn();
    render(NotificationCard, {
      props: { data: { notification: ITEM, now: NOW }, actions: { onOpen } },
    });

    await userEvent.click(screen.getByRole('button', { name: /Nova resposta/ }));

    expect(onOpen).toHaveBeenCalledWith(ITEM);
  });

  // triste
  it('is only reading without an action, and drops the unread dot once read', () => {
    render(NotificationCard, {
      props: { data: { notification: { ...ITEM, readAt: ITEM.createdAt }, now: NOW } },
    });

    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Não lida')).toBeNull();
  });
});

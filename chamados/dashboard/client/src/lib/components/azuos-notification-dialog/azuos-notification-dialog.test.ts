import { type Notification } from '@template/shared/schemas/notification.schema';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

import NotificationDialog, { countLabel, groupsOf } from './azuos-notification-dialog.svelte';

/* Notificações inventadas. */
function notification(overrides: Partial<Notification> = {}): Notification {
  return {
    id: '0196f3e8-0000-7000-8000-00000000a001',
    topic: 'ticket.assigned',
    severity: 'important',
    title: 'Chamado CH-0042 é seu',
    body: 'Impressora: não puxa papel.',
    action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
    createdAt: new Date().toISOString(),
    readAt: null,
    ...overrides,
  };
}

const IMPORTANT = notification();
const URGENT = notification({
  id: '0196f3e8-0000-7000-8000-00000000a0ff',
  severity: 'urgent',
  title: 'Servidor de arquivos fora do ar',
});

function setup(items: Notification[]) {
  const actions = { onOpen: vi.fn(), onMarkRead: vi.fn(), onClose: vi.fn() };
  render(NotificationDialog, { props: { data: { items }, state: { isOpen: true }, actions } });

  return actions;
}

afterEach(() => vi.useRealTimers());

describe('groupsOf / countLabel', () => {
  // feliz
  it('groups by level in the order of attention and counts like a person', () => {
    expect(groupsOf([IMPORTANT, URGENT]).map((group) => group.title)).toEqual([
      'Urgentes',
      'Importantes',
    ]);
    expect(countLabel(1)).toBe('uma notificação');
    expect(countLabel(3)).toBe('3 notificações');
  });

  // triste
  it('has no group for a level without notification', () => {
    expect(groupsOf([])).toEqual([]);
  });
});

describe('AzuosNotificationDialog', () => {
  // feliz
  it('shows how many there are, and "Li todas" marks all shown as read and closes', async () => {
    const actions = setup([IMPORTANT]);

    expect(await screen.findByText('uma notificação')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Li todas' }));

    expect(actions.onMarkRead).toHaveBeenCalledWith([IMPORTANT.id]);
    expect(actions.onClose).toHaveBeenCalledOnce();
  });

  it('opens the subject of a notification that is not urgent', async () => {
    const actions = setup([IMPORTANT]);

    await fireEvent.click(await screen.findByRole('button', { name: /Chamado CH-0042 é seu/ }));

    expect(actions.onOpen).toHaveBeenCalledWith(IMPORTANT);
  });

  it('closes with Escape when there is nothing urgent, marking all as read', async () => {
    const actions = setup([IMPORTANT]);

    await screen.findByRole('dialog');
    await fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    await waitFor(() => expect(actions.onClose).toHaveBeenCalled());
    expect(actions.onMarkRead).toHaveBeenCalledWith([IMPORTANT.id]);
  });

  // triste
  it('keeps the urgent on screen: no close, Escape asks, and "Li e entendi" waits the reading time', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const actions = setup([URGENT, IMPORTANT]);

    const acknowledge = await screen.findByRole('button', { name: 'Li e entendi' });
    expect(acknowledge).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull();
    /* A urgente se lê ali mesmo: a linha não é botão. */
    expect(screen.queryByRole('button', { name: /Servidor de arquivos/ })).toBeNull();

    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(actions.onClose).not.toHaveBeenCalled();
    expect(await screen.findByText(/libera em/)).toBeInTheDocument();

    await vi.advanceTimersByTimeAsync(11_000);
    await waitFor(() => expect(acknowledge).toBeEnabled());
    await fireEvent.click(acknowledge);

    expect(actions.onMarkRead).toHaveBeenCalledWith([URGENT.id, IMPORTANT.id]);
    expect(actions.onClose).toHaveBeenCalledOnce();
  });

  it('draws nothing when there is no notification to show', () => {
    setup([]);

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

import { describe, expect, it, vi } from 'vitest';

import { type TicketHistoryRow } from '../../../lib/db/schema/ticket-histories.schema';
import { type TicketRow } from '../../../lib/db/schema/tickets.schema';
import { type NotificationsService } from '../../notifications/service/notifications.service';
import { type TicketAssigneesService } from './ticket-assignees.service';
import { type TicketPeopleService } from './ticket-people.service';
import {
  panelPathOf,
  progressTopicOf,
  TicketNotificationsService,
} from './ticket-notifications.service';

/* Pessoas e chamado inventados. */
const CREATED_AT = new Date('2026-03-01T08:00:00.000Z');

function ticketRow(overrides: Partial<TicketRow> = {}): TicketRow {
  return {
    id: 42,
    status: 'in_progress',
    priority: 'medium',
    requesterId: 'u-bia',
    requesterEmail: 'bia@exemplo.test',
    requesterName: 'Bia Costa',
    area: 'infra',
    department: 'financeiro',
    computerId: null,
    projectId: null,
    customSystemName: null,
    githubIssueNumber: null,
    githubIssueUrl: null,
    problemType: 'printer',
    anydeskId: null,
    contactPhone: '62999999999',
    notifyWhatsapp: false,
    description: 'A impressora não puxa papel.',
    screenshotKey: null,
    assignee: 'Ana Lima',
    assigneeId: 'u-ana',
    solution: null,
    createdAt: CREATED_AT,
    startedAt: CREATED_AT,
    resolvedAt: null,
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  } as TicketRow;
}

function historyRow(overrides: Partial<TicketHistoryRow> = {}): TicketHistoryRow {
  return {
    id: 31,
    ticketId: 42,
    type: 'note',
    description: 'Liguei para o fornecedor.',
    statusAfter: 'in_progress',
    isVisibleToRequester: true,
    minutesSpent: null,
    authorName: 'Ana Lima',
    createdBy: 'ana@exemplo.test',
    createdAt: CREATED_AT,
    ...overrides,
  };
}

function setup() {
  const notify = vi.fn().mockResolvedValue(1);
  const listForArea = vi.fn().mockResolvedValue([
    { id: 'u-ana', name: 'Ana Lima' },
    { id: 'u-caio', name: 'Caio Reis' },
  ]);
  const watchersOf = vi.fn().mockResolvedValue([{ id: 'u-dora', name: 'Dora' }]);
  const service = new TicketNotificationsService(
    { notify } as unknown as NotificationsService,
    { listForArea } as unknown as TicketAssigneesService,
    { watchersOf } as unknown as TicketPeopleService,
  );

  return { service, notify, listForArea, watchersOf };
}

describe('TicketNotificationsService.opened', () => {
  // feliz
  it('tells the team of the area, and the chosen assignee that the ticket is theirs', async () => {
    const { service, notify, listForArea } = setup();

    await service.opened(ticketRow());

    expect(listForArea).toHaveBeenCalledWith('infra');
    expect(notify).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        topic: 'ticket.opened',
        /* A Ana é a responsável: ela recebe o aviso mais específico, não os dois. */
        recipients: ['u-caio'],
        exceptId: 'u-bia',
        title: 'Chamado CH-0042 aberto',
        action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
        dedupeKey: 'ticket:42:opened',
      }),
    );
    expect(notify).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        topic: 'ticket.assigned',
        recipients: ['u-ana'],
        exceptId: 'u-bia',
      }),
    );
  });

  // triste
  it('still tells nobody wrong when the team cannot be read, and skips the assignee when there is none', async () => {
    const { service, notify, listForArea } = setup();
    listForArea.mockRejectedValue(new Error('admin-console down'));

    await expect(service.opened(ticketRow({ assigneeId: null }))).resolves.toBeUndefined();

    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ recipients: [] }));
  });
});

describe('TicketNotificationsService.assigned', () => {
  // feliz
  it('tells the new assignee, never the person who made the change', async () => {
    const { service, notify } = setup();

    await service.assigned(ticketRow({ area: 'manutencao' }), 'u-root');

    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'ticket.assigned',
        recipients: ['u-ana'],
        exceptId: 'u-root',
        action: { label: 'Abrir o chamado', to: '/maintenance/tickets/42' },
      }),
    );
  });

  // triste
  it('does nothing for a ticket without assignee', async () => {
    const { service, notify } = setup();

    await service.assigned(ticketRow({ assigneeId: null }), 'u-root');

    expect(notify).not.toHaveBeenCalled();
  });
});

describe('TicketNotificationsService.progressed', () => {
  // feliz
  it('sends the assignee to the panel and the requester and linked people to the Central', async () => {
    const { service, notify } = setup();

    await service.progressed(
      ticketRow(),
      historyRow({ statusAfter: 'resolved', authorName: 'Caio Reis' }),
      'u-caio',
    );

    expect(notify).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        topic: 'ticket.closed',
        recipients: ['u-ana'],
        exceptId: 'u-caio',
        title: 'Chamado CH-0042 concluído',
        action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
        dedupeKey: 'ticket:42:history:31',
      }),
    );
    expect(notify).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        recipients: ['u-bia', 'u-dora'],
        action: { label: 'Acompanhar o chamado', to: '/support/tickets' },
      }),
    );
  });

  // triste
  it('keeps an internal note among who attends: the requester is not told', async () => {
    const { service, notify, watchersOf } = setup();

    await service.progressed(ticketRow(), historyRow({ isVisibleToRequester: false }), 'u-caio');

    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ topic: 'ticket.commented', recipients: ['u-ana'] }),
    );
    expect(watchersOf).not.toHaveBeenCalled();
  });
});

describe('progressTopicOf', () => {
  // feliz
  it('reads what the history did to the ticket', () => {
    expect(progressTopicOf({ status: 'in_progress' }, { statusAfter: 'resolved' })).toBe(
      'ticket.closed',
    );
    expect(progressTopicOf({ status: 'in_progress' }, { statusAfter: 'waiting_third_party' })).toBe(
      'ticket.status-changed',
    );
    expect(progressTopicOf({ status: 'in_progress' }, { statusAfter: 'in_progress' })).toBe(
      'ticket.commented',
    );
  });

  // triste
  it('calls reopening a status change, not a conclusion', () => {
    expect(progressTopicOf({ status: 'resolved' }, { statusAfter: 'in_progress' })).toBe(
      'ticket.status-changed',
    );
  });
});

describe('panelPathOf', () => {
  // feliz
  it('points each area to its own panel', () => {
    expect(panelPathOf({ id: 7, area: 'sistema' })).toBe('/system/tickets/7');
  });
});

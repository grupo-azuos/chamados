import { TICKET_UNASSIGNED_FILTER, type Ticket } from '@template/shared/schemas/ticket.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import {
  ticketCardFromUrl,
  ticketDataViewConfig,
  ticketFiltersFromUrl,
  ticketSearchFields,
  ticketServerScopeOf,
} from './ticket-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function ticket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 1,
    protocol: 'CH-0001',
    status: 'open',
    priority: 'high',
    requesterName: 'Bia Costa',
    area: 'infra',
    department: 'financeiro',
    problemType: 'printer',
    participantAreas: [],
    anydeskId: null,
    contactPhone: null,
    notifyWhatsapp: false,
    description: 'A impressora não puxa papel.',
    screenshotUrl: null,
    computerId: null,
    computerName: null,
    assignee: null,
    solution: null,
    createdAt: '2026-11-28T12:10:00.000Z',
    startedAt: null,
    resolvedAt: null,
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
}

const TICKETS = [
  ticket(),
  ticket({
    id: 2,
    status: 'in_progress',
    priority: 'low',
    assigneeId: 'u-ana',
    assignee: 'Ana',
    createdAt: '2026-06-01T12:00:00.000Z',
  }),
  ticket({
    id: 3,
    status: 'waiting_third_party',
    priority: 'medium',
    department: 'ti',
    projectId: 4,
  }),
  ticket({
    id: 4,
    status: 'cancelled',
    priority: 'low',
    createdAt: '2026-01-01T12:00:00.000Z',
    assigneeId: 'u-ana',
  }),
];

const config = ticketDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(TICKETS, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.id,
  );
}

const NO_PANEL = { status: '', priority: '', problemType: '', assigneeId: '', projectId: '' };

describe('ticketDataViewConfig', () => {
  // feliz
  it('cuts by each card, the groups taking every stage of the group', () => {
    expect(only({ cardKey: 'open' })).toEqual([1]);
    expect(only({ cardKey: 'in_progress' })).toEqual([2]);
    expect(only({ cardKey: 'waiting' })).toEqual([3]);
    expect(only({ cardKey: 'solved' })).toEqual([]);
  });

  // feliz
  it('cuts by the indicators, the department and the panel', () => {
    expect(only({ indicatorKeys: ['unassigned'] })).toEqual([1, 3]);
    expect(only({ indicatorKeys: ['high'] })).toEqual([1]);
    expect(only({ indicatorKeys: ['recent'] })).toEqual([1, 3]);
    expect(only({ indicatorKeys: ['cancelled'] })).toEqual([4]);
    expect(only({ featured: 'ti' })).toEqual([3]);
    expect(only({ panel: { ...NO_PANEL, assigneeId: TICKET_UNASSIGNED_FILTER } })).toEqual([1, 3]);
    expect(only({ panel: { ...NO_PANEL, assigneeId: 'u-ana', priority: 'low' } })).toEqual([2, 4]);
    expect(only({ panel: { ...NO_PANEL, projectId: '4' } })).toEqual([3]);
  });

  // feliz
  it('searches the protocol, the requester and the description', () => {
    expect(ticketSearchFields(ticket())).toContain('CH-0001');
    expect(only({ search: 'bia impressora' })).toEqual([1, 2, 3, 4]);
    expect(only({ search: 'ana' })).toEqual([2]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'open', featured: 'ti' })).toEqual([]);
  });
});

describe('ticketServerScopeOf', () => {
  // feliz
  it('sends the department, the panel and the chosen card to the server', () => {
    const view = {
      ...clearedStateOf(config),
      featured: 'ti',
      cardKey: 'waiting',
      panel: { ...NO_PANEL, priority: 'high' },
    };

    expect(ticketServerScopeOf(view, 'impressora')).toEqual({
      search: 'impressora',
      status: undefined,
      statusGroup: 'waiting',
      priority: 'high',
      department: 'ti',
      problemType: undefined,
      assigneeId: undefined,
      projectId: undefined,
    });
  });

  // triste
  it('lets the stage of the panel win over the card, never both', () => {
    const view = {
      ...clearedStateOf(config),
      cardKey: 'waiting',
      panel: { ...NO_PANEL, status: 'open' },
    };

    expect(ticketServerScopeOf(view, '')).toMatchObject({
      status: 'open',
      statusGroup: undefined,
      search: undefined,
    });
  });
});

describe('the address of the queue', () => {
  // feliz
  it('turns the Panel link into the card, and the rest into the filters', () => {
    expect(ticketCardFromUrl(new URLSearchParams('status=open'))).toBe('open');
    expect(ticketCardFromUrl(new URLSearchParams('statusGroup=solved'))).toBe('solved');
    expect(ticketFiltersFromUrl(new URLSearchParams('status=cancelled&priority=high'))).toEqual({
      priority: 'high',
      status: 'cancelled',
    });
  });

  // triste
  it('opens clean without anything in the address', () => {
    expect(ticketCardFromUrl(new URLSearchParams(''))).toBeNull();
    expect(ticketFiltersFromUrl(new URLSearchParams('view=kanban'))).toBeNull();
  });
});

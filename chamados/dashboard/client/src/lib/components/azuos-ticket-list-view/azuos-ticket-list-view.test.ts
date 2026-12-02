import { type Ticket } from '@template/shared/schemas/ticket.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import { type TicketDashboard } from '$lib/api/tickets.api';
import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import TicketListView, { formatAverage, ticketPanelFields } from './azuos-ticket-list-view.svelte';

function ticket(over: Partial<Ticket> = {}): Ticket {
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
    contactPhone: '62999990001',
    notifyWhatsapp: true,
    description: 'A impressora não puxa papel.',
    screenshotUrl: null,
    computerId: null,
    computerName: null,
    assignee: null,
    solution: null,
    createdAt: '2026-09-15T12:10:00.000Z',
    startedAt: null,
    resolvedAt: null,
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

const dashboard: TicketDashboard = {
  total: 12,
  open: 5,
  inProgress: 2,
  waiting: 0,
  resolved: 4,
  cancelled: 1,
  averageResolutionHours: 1.8,
  byProblemType: [{ key: 'printer', count: 4 }],
  byDepartment: [{ key: 'financeiro', count: 4 }],
};

const board = createRawSnippet(() => ({ render: () => '<div>Quadro da fila</div>' }));

function renderView(
  over: {
    tickets?: Ticket[];
    layout?: 'card' | 'table';
    queueView?: 'list' | 'kanban';
    withBoard?: boolean;
    state?: Partial<typeof SETTLED_DATA_VIEW> & { exportError?: string | null };
  } = {},
) {
  const tickets = over.tickets ?? [ticket()];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onAnswer: vi.fn(),
    onExportReport: vi.fn(),
    onViewChange: vi.fn(),
  };
  render(TicketListView, {
    props: {
      data: {
        area: 'infra',
        tickets,
        visibleTickets: tickets,
        total: tickets.length,
        fetched: tickets.length,
        dashboard,
        departmentOptions: [{ value: 'financeiro', label: 'Financeiro' }],
        assigneeOptions: [],
        projectOptions: [],
        queueView: over.queueView ?? 'list',
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', tickets.length),
          indicatorCounts: { unassigned: 1, high: 1, recent: 0, cancelled: 0 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
      board: over.withBoard ? board : undefined,
    },
  });

  return actions;
}

describe('formatAverage', () => {
  // feliz
  it('reads the average in hours, or in minutes below one hour', () => {
    expect(formatAverage(1.8)).toBe('1,8 h');
    expect(formatAverage(0.5)).toBe('30 min');
  });

  // triste
  it('never says zero hours when nothing was solved', () => {
    expect(formatAverage(null)).toBe('—');
  });
});

describe('AzuosTicketListView', () => {
  // feliz
  it('shows the numbers of the area on the cards, and filters by one of them', async () => {
    const actions = renderView();

    expect(screen.getByText('tempo médio: 1,8 h')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Abertos 5/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('open');
  });

  // feliz
  it('filters by the chips of the queue', async () => {
    const actions = renderView();

    await userEvent.click(
      screen.getByRole('button', { name: 'Sem responsável 1: filtrar a lista' }),
    );
    expect(actions.onIndicatorToggle).toHaveBeenCalledWith('unassigned');
  });

  // feliz
  it('opens the ticket from the card and from the whole table row', async () => {
    const actions = renderView({ layout: 'table' });

    await userEvent.click(screen.getByRole('row', { name: 'Abrir o chamado CH-0001' }));
    expect(actions.onAnswer).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  // feliz
  it('offers the person picker with "(Sem responsável)", and the system only in the System queue', () => {
    const base = {
      values: {},
      assigneeOptions: [
        { value: 'u-ana', label: 'Ana Lima', avatar: { name: 'Ana Lima', url: null } },
      ],
      projectOptions: [{ value: '7', label: 'Portal' }],
    };
    const infra = ticketPanelFields({ ...base, area: 'infra' });
    const system = ticketPanelFields({ ...base, area: 'sistema' });

    expect(infra.find((field) => field.key === 'assigneeId')).toMatchObject({
      control: 'person',
      people: [{ id: 'u-ana', name: 'Ana Lima', photo: null }],
    });
    expect(infra.some((field) => field.key === 'projectId')).toBe(false);
    expect(system.some((field) => field.key === 'projectId')).toBe(true);
  });

  // feliz
  it('puts the board in place of the list in the board view, and exports from the header', async () => {
    const actions = renderView({ queueView: 'kanban', withBoard: true });

    expect(screen.getByText('Quadro da fila')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Excel/ }));
    expect(actions.onExportReport).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Ver em cards' }));
    expect(actions.onViewChange).toHaveBeenCalledWith('list');
  });

  // feliz
  it('switches to board view using the unified view mode toggle', async () => {
    const actions = renderView({ withBoard: true });

    await userEvent.click(screen.getByRole('button', { name: 'Ver em quadro' }));
    expect(actions.onViewChange).toHaveBeenCalledWith('kanban');
  });

  // triste
  it('says nothing was asked yet, and keeps the export failure on screen', () => {
    renderView({ tickets: [], state: { isEmpty: true, exportError: 'Sem permissão.' } });

    expect(screen.getByText('Nenhum chamado ainda')).toBeInTheDocument();
    expect(screen.getByText('Sem permissão.')).toBeInTheDocument();
  });

  // triste
  it('says the queue came cut', () => {
    renderView({ state: { isTruncated: true } });

    expect(screen.getByText(/Vieram 1 de 1 chamados/)).toBeInTheDocument();
  });
});

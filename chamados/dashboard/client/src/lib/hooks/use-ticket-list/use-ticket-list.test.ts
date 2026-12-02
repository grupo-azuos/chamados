import { TICKET_UNASSIGNED_FILTER, type Ticket } from '@template/shared/schemas/ticket.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { replaceState } from '$app/navigation';
import { page as currentPage } from '$app/state';
import { type AreaContext } from '$lib/hooks/use-area-context/use-area-context.svelte';
import { ApiError } from '$lib/api/http-client';
import { triggerBrowserDownload } from '$lib/utils/download-file.util';
import Harness from './use-ticket-list-harness.test.svelte';
import {
  TICKETS_BOARD_SIZE,
  toAssigneeFilterOptions,
  toProjectFilterOptions,
  type TicketListModel,
} from './use-ticket-list.svelte';

vi.mock('$lib/api/tickets.api', () => ({
  ticketsApi: {
    list: vi.fn(),
    dashboard: vi.fn(),
    update: vi.fn(),
    exportReport: vi.fn(),
    assigneeOptions: vi.fn(),
  },
}));

vi.mock('$lib/api/software-projects.api', () => ({
  softwareProjectsApi: { list: vi.fn() },
}));

vi.mock('$lib/utils/download-file.util', () => ({ triggerBrowserDownload: vi.fn() }));

const { ticketsApi } = await import('$lib/api/tickets.api');
const { softwareProjectsApi } = await import('$lib/api/software-projects.api');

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
    contactPhone: '62999990001',
    notifyWhatsapp: false,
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
    ...overrides,
  };
}

function page(items: Ticket[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

const emptyDashboard = {
  total: 0,
  open: 0,
  inProgress: 0,
  waiting: 0,
  resolved: 0,
  cancelled: 0,
  averageResolutionHours: null,
  byProblemType: [],
  byDepartment: [],
};

/** Monta o model. O objeto devolvido tem getters, então continua vivo enquanto o teste roda. */
function mountModel(area: AreaContext = 'infra'): TicketListModel {
  let model!: TicketListModel;
  render(Harness, { props: { area, onReady: (ready: TicketListModel) => (model = ready) } });

  return model;
}

async function mountLoadedModel(area: AreaContext = 'infra'): Promise<TicketListModel> {
  const model = mountModel(area);
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

/* O endereço é de escopo de módulo no apoio do `$app/state`: cada teste começa na fila limpa. */
function visitingUrl(path = '/infra/tickets') {
  (currentPage as { url: URL }).url = new URL(`http://localhost:5173${path}`);
}

function setUp(path = '/infra/tickets') {
  visitingUrl(path);
  window.localStorage.clear();
  window.sessionStorage.clear();
  (currentPage as { data: Record<string, unknown> }).data = {};
  vi.mocked(ticketsApi.list)
    .mockReset()
    .mockResolvedValue(page([ticket()]));
  vi.mocked(ticketsApi.dashboard).mockReset().mockResolvedValue(emptyDashboard);
  vi.mocked(ticketsApi.assigneeOptions).mockResolvedValue([
    { id: 'u-ana', name: 'Ana Lima', avatarUrl: 'https://fotos.example/ana.png' },
  ]);
  vi.mocked(replaceState).mockClear();
}

describe('useTicketListModel', () => {
  beforeEach(() => setUp());

  // feliz
  it('brings the queue of the area at once, up to the ceiling', async () => {
    const model = await mountLoadedModel();

    expect(model.data.tickets[0]?.protocol).toBe('CH-0001');
    expect(ticketsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ area: 'infra', page: 1, pageSize: TICKETS_BOARD_SIZE }),
    );
  });

  // feliz
  it('sends the department, the panel and the chosen card together to the API', async () => {
    const model = await mountLoadedModel();

    model.actions.onFeaturedChange('rh');
    model.actions.onPanelFilterChange('priority', 'high');
    model.actions.onCardToggle('waiting');

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({
          department: 'rh',
          priority: 'high',
          statusGroup: 'waiting',
          status: undefined,
        }),
      ),
    );
  });

  // feliz
  it('asks for the queue of the person picked, offering the people of the area with photo', async () => {
    const model = await mountLoadedModel();
    await waitFor(() => expect(model.data.assigneeOptions).toHaveLength(2));

    model.actions.onPanelFilterChange('assigneeId', TICKET_UNASSIGNED_FILTER);

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ assigneeId: TICKET_UNASSIGNED_FILTER }),
      ),
    );
  });

  // feliz
  it('opens on the "open" card when the Panel link asks for it', async () => {
    setUp('/infra/tickets?status=open');
    const model = await mountLoadedModel();

    expect(model.data.view.cardKey).toBe('open');
    expect(ticketsApi.list).toHaveBeenCalledWith(expect.objectContaining({ status: 'open' }));
  });

  // feliz
  it('remembers the selected status card and indicator chips when returning to the queue', async () => {
    (currentPage as { data: Record<string, unknown> }).data = { user: { id: 'u-1' } };
    const first = await mountLoadedModel();
    first.actions.onCardToggle('in_progress');
    first.actions.onIndicatorToggle('high');
    flushSync();

    vi.mocked(ticketsApi.list).mockClear();
    const returned = await mountLoadedModel();

    expect(returned.data.view.cardKey).toBe('in_progress');
    expect(returned.data.view.indicatorKeys).toEqual(['high']);
    expect(ticketsApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'in_progress' }),
    );
  });

  // feliz
  it('clears every cut at once', async () => {
    const model = await mountLoadedModel();
    model.actions.onFeaturedChange('rh');
    model.actions.onIndicatorToggle('high');
    flushSync();

    model.actions.onClearAll();
    flushSync();

    expect(model.data.view.featuredValue).toBe('');
    expect(model.data.view.indicatorKeys).toEqual([]);
    expect(model.state.hasFilter).toBe(false);
  });

  // feliz
  it('counts the chips over what came, and keeps the cards on the indicators of the area', async () => {
    vi.mocked(ticketsApi.list).mockResolvedValue(
      page([ticket(), ticket({ id: 2, assigneeId: 'u-ana', priority: 'low' })]),
    );
    vi.mocked(ticketsApi.dashboard).mockResolvedValue({ ...emptyDashboard, open: 40 });
    const model = await mountLoadedModel();

    await waitFor(() => expect(model.data.dashboard?.open).toBe(40));
    expect(model.data.view.indicatorCounts).toMatchObject({ unassigned: 1, high: 1 });
  });

  // triste
  it('separates an empty queue from a queue hidden by the cuts', async () => {
    vi.mocked(ticketsApi.list).mockResolvedValue(page([]));
    const empty = await mountLoadedModel();
    expect(empty.state.isEmpty).toBe(true);

    vi.mocked(ticketsApi.list).mockResolvedValue(page([ticket()]));
    const filtered = await mountLoadedModel();
    filtered.actions.onIndicatorToggle('cancelled');
    flushSync();
    expect(filtered.state.isFilteredOut).toBe(true);
    expect(filtered.state.isEmpty).toBe(false);
  });

  // triste
  it('does not call the queue empty while it is still loading', () => {
    vi.mocked(ticketsApi.list).mockReturnValue(new Promise(() => {}));
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });

  // triste
  it('reports the failure with the reason the server gave', async () => {
    vi.mocked(ticketsApi.list).mockRejectedValue(new ApiError(503, 'Banco fora do ar.'));
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('Banco fora do ar.'));
  });

  // triste
  it('says the queue came cut, and then searches the longest term on the server too', async () => {
    vi.mocked(ticketsApi.list).mockResolvedValue(page([ticket()], 900));
    const model = await mountLoadedModel();
    expect(model.state.isTruncated).toBe(true);

    model.actions.onSearchChange('bia impressora');
    flushSync();

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'impressora' }),
      ),
    );
  });

  // triste
  it('does not refetch the indicators when a cut changes', async () => {
    const model = await mountLoadedModel();
    await waitFor(() => expect(ticketsApi.dashboard).toHaveBeenCalledOnce());

    model.actions.onPanelFilterChange('status', 'resolved');
    flushSync();

    expect(ticketsApi.dashboard).toHaveBeenCalledOnce();
  });

  describe('onExportReport', () => {
    // feliz
    it('downloads the file with the same cut as the queue', async () => {
      vi.mocked(ticketsApi.exportReport).mockResolvedValue({
        blob: new Blob(['x']),
        fileName: 'chamados.xlsx',
      });
      const model = await mountLoadedModel();
      model.actions.onFeaturedChange('rh');

      model.actions.onExportReport('xlsx');
      await waitFor(() => expect(model.state.exportingFormat).toBeNull());

      expect(ticketsApi.exportReport).toHaveBeenCalledWith(
        expect.objectContaining({ department: 'rh', area: 'infra' }),
        'xlsx',
      );
      expect(triggerBrowserDownload).toHaveBeenCalledWith(expect.any(Blob), 'chamados.xlsx');
    });

    // triste
    it('shows the reason instead of a silently missing download', async () => {
      vi.mocked(ticketsApi.exportReport).mockRejectedValue(
        new ApiError(403, 'Seu perfil não permite consultar os chamados.'),
      );
      const model = await mountLoadedModel();

      model.actions.onExportReport('pdf');

      await waitFor(() => {
        expect(model.state.exportError).toBe('Seu perfil não permite consultar os chamados.');
        expect(model.state.exportingFormat).toBeNull();
      });
    });
  });
});

describe('useTicketListModel — the board view', () => {
  beforeEach(() => setUp());

  // feliz
  it('opens on the board when the address asks, with the same single query', async () => {
    setUp('/infra/tickets?view=kanban');
    const model = await mountLoadedModel();

    expect(model.data.queueView).toBe('kanban');
    expect(ticketsApi.list).toHaveBeenCalledTimes(1);
  });

  // feliz
  it('switches to the board and back, writing the choice on the address', async () => {
    const model = await mountLoadedModel();

    model.actions.onViewChange('kanban');
    await waitFor(() => expect(model.data.queueView).toBe('kanban'));
    expect(replaceState).toHaveBeenCalled();

    model.actions.onViewChange('list');
    await waitFor(() => expect(model.data.queueView).toBe('list'));
  });

  // triste
  it('ignores a click on the view already in use', async () => {
    const model = await mountLoadedModel();

    model.actions.onViewChange('list');

    expect(replaceState).not.toHaveBeenCalled();
  });
});

describe('useTicketListModel — the system filter', () => {
  beforeEach(() => {
    setUp('/system/tickets');
    vi.mocked(softwareProjectsApi.list)
      .mockReset()
      .mockResolvedValue({
        items: [{ id: 7, name: 'Portal do cliente' }] as never,
        total: 1,
        page: 1,
        pageSize: 100,
      });
  });

  // feliz
  it('offers the registered systems and asks the queue of the one picked', async () => {
    const model = await mountLoadedModel('sistema');
    await waitFor(() =>
      expect(model.data.projectOptions).toEqual([{ value: '7', label: 'Portal do cliente' }]),
    );

    model.actions.onPanelFilterChange('projectId', '7');

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(expect.objectContaining({ projectId: 7 })),
    );
  });

  // triste
  it('never asks for systems, nor sends one, outside the System queue', async () => {
    const model = await mountLoadedModel('infra');
    model.actions.onPanelFilterChange('projectId', '7');
    flushSync();

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ projectId: undefined }),
      ),
    );
    expect(softwareProjectsApi.list).not.toHaveBeenCalled();
  });

  // triste
  it('refuses a system id that is not a number', async () => {
    const model = await mountLoadedModel('sistema');
    model.actions.onPanelFilterChange('projectId', 'abc');
    flushSync();

    await waitFor(() =>
      expect(ticketsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ projectId: undefined }),
      ),
    );
  });
});

describe('toProjectFilterOptions', () => {
  // feliz
  it('turns each system into an option by its id', () => {
    expect(toProjectFilterOptions([{ id: 3, name: 'ERP' }])).toEqual([
      { value: '3', label: 'ERP' },
    ]);
  });

  // triste
  it('offers nothing when no system is registered', () => {
    expect(toProjectFilterOptions([])).toEqual([]);
  });
});

describe('toAssigneeFilterOptions', () => {
  // feliz
  it('puts the tickets nobody took first, then the people of the area with photo', () => {
    expect(
      toAssigneeFilterOptions([{ id: 'u-ana', name: 'Ana Lima', avatarUrl: 'https://f/ana.png' }]),
    ).toEqual([
      { value: 'none', label: '(Sem responsável)' },
      {
        value: 'u-ana',
        label: 'Ana Lima',
        avatar: { name: 'Ana Lima', url: 'https://f/ana.png' },
        separatorBefore: true,
      },
    ]);
  });

  // triste
  it('still offers the unassigned queue when nobody attends the area, or has no photo', () => {
    expect(toAssigneeFilterOptions([])).toEqual([{ value: 'none', label: '(Sem responsável)' }]);
    expect(toAssigneeFilterOptions([{ id: 'u-bia', name: 'Bia' }])[1]?.avatar?.url).toBeNull();
  });
});

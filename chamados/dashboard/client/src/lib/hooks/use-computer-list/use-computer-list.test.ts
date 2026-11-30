import { boardDrillSchema, drillParam } from '@template/shared/schemas/board-drill.schema';
import { type ComputerListItem } from '@template/shared/schemas/computer.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { triggerBrowserDownload } from '$lib/utils/download-file.util';
import Harness from './use-computer-list-harness.test.svelte';
import {
  clampPage,
  inventoryDepartmentOptions,
  nextSort,
  responsibleOptionsOf,
  scheduledDayByComputer,
  sortComputers,
  summarizeComputers,
  type ComputerListModel,
} from './use-computer-list.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

vi.mock('$lib/api/computers.api', () => ({
  computersApi: {
    list: vi.fn(),
    findById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    exportReport: vi.fn(),
  },
}));

vi.mock('$lib/utils/download-file.util', () => ({ triggerBrowserDownload: vi.fn() }));

/* Os agendamentos vêm da Manutenção: sem nenhum, a lista não muda. */
vi.mock('$lib/api/maintenances.api', () => ({
  maintenancesApi: { schedules: vi.fn().mockResolvedValue([]) },
}));

const { computersApi } = await import('$lib/api/computers.api');
const { goto } = await import('$app/navigation');
const { page: appPage } = await import('$app/state');

const GB = 1024 ** 3;

function computer(over: Partial<ComputerListItem> = {}): ComputerListItem {
  return {
    ticketsThisMonth: 0,
    preventiveStatus: 'ok',
    lastPreventiveAt: '2026-10-01T12:00:00.000Z',
    activeAlerts: 0,
    activeAlertMetrics: [],
    id: 1,
    name: 'RECEPCAO-01',
    displayName: 'Recepção — balcão',
    responsibleId: 'person-bia-costa',
    responsibleName: 'Bia Costa',
    responsibleAvatarUrl: null,
    departmentId: null,
    departmentName: null,
    notes: null,
    kind: 'desktop',
    hardware: {
      os: 'Microsoft Windows 11 Pro',
      platform: 'windows',
      platformVersion: '10.0.26100',
      kernelVersion: '10.0.26100',
      arch: 'amd64',
      cpuModel: 'Intel Core i5-12400',
      logicalCpus: 12,
      physicalCpus: 6,
      totalMemoryBytes: 16 * GB,
      macAddress: '00:00:5E:00:53:01',
      localIp: '198.51.100.11',
      totalDiskBytes: 480 * GB,
      freeDiskBytes: 210 * GB,
      uptimeSeconds: 3600,
      bootTime: '2026-09-23T09:00:00.000Z',
    },
    healthScore: 100,
    healthStatus: 'good',
    warnings: [],
    isOnline: true,
    lastSeenAt: '2026-09-23T11:58:00.000Z',
    agentVersion: '1.0.0',
    isArchived: false,
    isBlocked: false,
    blockReason: null,
    disposedAt: null,
    disposalType: null,
    disposalReason: null,
    createdAt: '2026-05-01T12:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function page(items: ComputerListItem[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

/** Monta o model. O objeto devolvido tem getters, então continua vivo enquanto o teste roda. */
function mountModel(): ComputerListModel {
  let model!: ComputerListModel;
  render(Harness, { props: { onReady: (ready: ComputerListModel) => (model = ready) } });

  return model;
}

async function mountLoadedModel(): Promise<ComputerListModel> {
  const model = mountModel();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

describe('summarizeComputers', () => {
  // feliz
  it('counts the park by what matters to whoever opens the screen', () => {
    const summary = summarizeComputers([
      computer(),
      computer({
        id: 2,
        healthStatus: 'critical',
        isOnline: false,
        hardware: { ...computer().hardware, totalMemoryBytes: 4 * GB },
      }),
      computer({ id: 3, healthStatus: 'attention', isOnline: false, lastSeenAt: null }),
      computer({ id: 4, activeAlerts: 2, activeAlertMetrics: ['cpu', 'memory'] }),
      computer({ id: 5, activeAlerts: 1, activeAlertMetrics: ['memory'] }),
    ]);

    expect(summary).toEqual({
      total: 5,
      online: 3,
      offline: 2,
      withAlerts: 2,
      cpuHigh: 1,
      memoryHigh: 2,
      critical: 1,
      attention: 1,
      neverSeen: 1,
      needsUpgrade: 1,
    });
  });

  // triste
  it('counts an empty park as zero, not as missing', () => {
    expect(summarizeComputers([])).toEqual({
      total: 0,
      online: 0,
      offline: 0,
      withAlerts: 0,
      cpuHigh: 0,
      memoryHigh: 0,
      critical: 0,
      attention: 0,
      neverSeen: 0,
      needsUpgrade: 0,
    });
  });
});

describe('scheduledDayByComputer', () => {
  const schedule = {
    id: 7,
    computerId: 7,
    computerName: 'PC-7',
    computerDisplayName: null,
    computerDepartment: null,
    scheduledFor: '2026-11-05',
    note: null,
    createdAt: '2026-10-21T12:00:00.000Z',
    createdBy: 'suporte@teste.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
  };

  // feliz
  it('gives each machine its scheduled day', () => {
    expect(scheduledDayByComputer([schedule])).toEqual({ 7: '2026-11-05' });
  });

  // triste
  it('gives nothing while the schedules have not arrived', () => {
    expect(scheduledDayByComputer(undefined)).toEqual({});
  });
});

/* O recorte de um clique no Painel chega pela URL (`?drill=`) e soma ao filtro da lista. */
describe('sortComputers', () => {
  const park = [
    computer({
      id: 1,
      name: 'FISCAL-D02',
      displayName: null,
      healthScore: 90,
      responsibleName: 'Bruno',
      ticketsThisMonth: 1,
    }),
    computer({
      id: 2,
      name: 'FISCAL-D10',
      displayName: null,
      healthScore: 40,
      responsibleName: null,
      responsibleId: null,
      ticketsThisMonth: 5,
      lastSeenAt: null,
    }),
    computer({
      id: 3,
      name: 'ANALYZE-D01',
      displayName: null,
      healthScore: 70,
      responsibleName: 'Ana',
      ticketsThisMonth: 1,
    }),
  ];
  const ids = (list: ComputerListItem[]) => list.map((item) => item.id);

  // feliz
  it('keeps the machine number order by default and reverses it on request', () => {
    expect(ids(sortComputers(park, { field: 'number', direction: 'asc' }))).toEqual([3, 1, 2]);
    expect(ids(sortComputers(park, { field: 'number', direction: 'desc' }))).toEqual([2, 1, 3]);
  });

  it('puts the worst health first and the busiest machine first when asked', () => {
    expect(ids(sortComputers(park, { field: 'health', direction: 'asc' }))).toEqual([2, 3, 1]);
    /* Empate (1 chamado) cai no número da máquina: a ordem não pula a cada atualização. */
    expect(ids(sortComputers(park, { field: 'tickets', direction: 'desc' }))).toEqual([2, 3, 1]);
  });

  // triste
  it('sends the missing responsible and the machine that never connected to the end, both ways', () => {
    expect(ids(sortComputers(park, { field: 'responsible', direction: 'asc' }))).toEqual([3, 1, 2]);
    expect(ids(sortComputers(park, { field: 'responsible', direction: 'desc' }))).toEqual([
      1, 3, 2,
    ]);
    expect(ids(sortComputers(park, { field: 'lastSeen', direction: 'desc' })).at(-1)).toBe(2);
  });
});

describe('nextSort and clampPage', () => {
  // feliz
  it('flips the direction on the same column and starts a new one ascending', () => {
    expect(nextSort({ field: 'health', direction: 'asc' }, 'health')).toEqual({
      field: 'health',
      direction: 'desc',
    });
    expect(nextSort({ field: 'health', direction: 'desc' }, 'tickets')).toEqual({
      field: 'tickets',
      direction: 'asc',
    });
  });

  // triste
  it('never points at a page that does not exist', () => {
    expect(clampPage(3, 30, 24)).toBe(2);
    expect(clampPage(5, 0, 24)).toBe(1);
    expect(clampPage(0, 30, 24)).toBe(1);
  });
});

describe('responsibleOptionsOf', () => {
  // feliz
  it('offers each directory person who answers for a machine once, with the photo, by name', () => {
    const options = responsibleOptionsOf([
      computer({
        id: 1,
        responsibleName: 'Bia Costa',
        responsibleId: 'p-bia',
        responsibleAvatarUrl: '/bia.png',
      }),
      computer({
        id: 2,
        responsibleName: 'Ana Lima',
        responsibleId: 'p-ana',
        responsibleAvatarUrl: null,
      }),
      computer({
        id: 3,
        responsibleName: 'Bia Costa',
        responsibleId: 'p-bia',
        responsibleAvatarUrl: '/bia.png',
      }),
    ]);

    expect(options).toEqual([
      { id: 'p-ana', name: 'Ana Lima', photo: null },
      { id: 'p-bia', name: 'Bia Costa', photo: '/bia.png' },
    ]);
  });

  // triste
  it('leaves out machines without responsible, and names a person the directory lost', () => {
    const options = responsibleOptionsOf([
      computer({ id: 1, responsibleName: null, responsibleId: null }),
      computer({ id: 2, responsibleName: null, responsibleId: 'p-gone' }),
    ]);

    expect(options).toEqual([
      { id: 'p-gone', name: '(Pessoa fora da lista do escritório)', photo: null },
    ]);
  });
});

describe('inventoryDepartmentOptions', () => {
  // feliz
  /* "Não informado" logo abaixo de "Todos os departamentos", e os do RH depois de uma linha. */
  it('puts "Não informado" on top and draws a line before the HR departments', () => {
    const options = inventoryDepartmentOptions([
      { value: '3', label: 'Fiscal' },
      { value: '9', label: 'Não informado' },
      { value: '4', label: 'Jurídico' },
    ]);

    expect(options).toEqual([
      { value: 'none', label: 'Não informado' },
      { value: '3', label: 'Fiscal', separatorBefore: true },
      { value: '4', label: 'Jurídico' },
    ]);
  });

  // triste
  it('still offers "Não informado" while HR has not answered', () => {
    expect(inventoryDepartmentOptions([])).toEqual([{ value: 'none', label: 'Não informado' }]);
  });
});
describe('useComputerListModel with a board cut', () => {
  const DRILL = boardDrillSchema.parse({
    source: 'computers',
    groupBy: 'kind',
    filterId: null,
    key: 'notebook',
    label: 'Notebook',
    title: 'Máquinas por tipo',
  });

  beforeEach(() => {
    vi.mocked(computersApi.list).mockResolvedValue(page([]));
  });

  afterEach(() => {
    appPage.url = new URL('http://localhost:5173/infra/computers');
  });

  // feliz
  it('asks the API for the clicked block and says so on the banner', async () => {
    appPage.url = new URL(
      `http://localhost:5173/infra/computers?drill=${encodeURIComponent(drillParam(DRILL))}`,
    );

    const model = await mountLoadedModel();

    expect(computersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ drill: expect.objectContaining({ key: 'notebook' }) }),
    );
    expect(model.data.drillBanner?.summary).toContain('Máquinas por tipo');
    /* Vazio com recorte é "o recorte escondeu tudo", não "o inventário está vazio". */
    expect(model.state.isFilteredOut).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });

  // triste
  it('opens without the cut, and warns, when the address cannot be read', async () => {
    appPage.url = new URL('http://localhost:5173/infra/computers?drill=%7Boops');

    const model = await mountLoadedModel();

    /* Nenhuma busca levou o recorte quebrado: nem a da lista, nem a do resumo. */
    expect(
      vi.mocked(computersApi.list).mock.calls.every(([query]) => query.drill === undefined),
    ).toBe(true);
    expect(model.data.drillBanner?.notice).not.toBeNull();
    expect(model.state.isEmpty).toBe(true);
  });

  // triste
  /* O filtro de Local saiu: um link antigo com `location` abre sem ele, e o departamento vale. */
  it('ignores the old Local filter in an address, keeping the department', async () => {
    appPage.url = new URL(
      `http://localhost:5173/infra/computers?departmentId=8&location=${encodeURIComponent('RECEPÇÃO')}`,
    );

    const model = await mountLoadedModel();

    expect(model.data.view.featuredValue).toBe('8');
    expect(vi.mocked(computersApi.list).mock.calls.every(([query]) => !('location' in query))).toBe(
      true,
    );
  });
});

describe('useComputerListModel', () => {
  beforeEach(() => {
    window.localStorage.clear();
    appPage.url = new URL('http://localhost:5173/infra/computers');
    vi.mocked(computersApi.list)
      .mockReset()
      .mockResolvedValue(
        page([
          computer(),
          computer({
            id: 2,
            name: 'FINANCEIRO-02',
            isOnline: false,
            healthStatus: 'critical',
            healthScore: 20,
            kind: 'notebook',
            responsibleId: null,
            responsibleName: null,
          }),
        ]),
      );
    vi.mocked(goto).mockClear();
  });

  // feliz
  it('brings the park once, without the archived, and counts each card from it', async () => {
    const model = await mountLoadedModel();

    expect(computersApi.list).toHaveBeenCalledTimes(1);
    expect(computersApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ includeArchived: undefined, page: 1, pageSize: 200 }),
    );
    expect(model.data.computers).toHaveLength(2);
    expect(model.data.view.cardCounts).toMatchObject({ online: 1, critical: 1 });
  });

  // feliz
  it('filters on screen by the card, the panel and the search, without asking again', async () => {
    const model = await mountLoadedModel();

    model.actions.onCardToggle('critical');
    flushSync();
    expect(model.data.computers.map((item) => item.id)).toEqual([2]);

    model.actions.onCardToggle('critical');
    model.actions.onPanelFilterChange('kind', 'notebook');
    model.actions.onPanelFilterChange('responsible', 'none');
    flushSync();
    expect(model.data.computers.map((item) => item.id)).toEqual([2]);

    model.actions.onClearAll();
    model.actions.onSearchChange('recepcao bia');
    flushSync();
    expect(model.data.computers.map((item) => item.id)).toEqual([1]);
    expect(computersApi.list).toHaveBeenCalledTimes(1);
  });

  // feliz
  it('asks the server for the archived machines only when they are asked for', async () => {
    const model = await mountLoadedModel();

    model.actions.onPanelFilterChange('archived', 'yes');

    await waitFor(() =>
      expect(computersApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ includeArchived: true }),
      ),
    );
  });

  // feliz
  it('opens on the card the Panel link asks for, and remembers the panel on the next visit', async () => {
    appPage.url = new URL('http://localhost:5173/infra/computers?healthStatus=critical');
    const model = await mountLoadedModel();

    expect(model.data.view.cardKey).toBe('critical');
  });

  // feliz
  it('opens the machine record by its own address, and sorts by the clicked column', async () => {
    const model = await mountLoadedModel();

    model.actions.onOpen(computer({ id: 42 }));
    expect(goto).toHaveBeenCalledWith('/infra/computers/42');

    model.actions.onSortChange('health');
    flushSync();
    expect(model.data.sort).toEqual({ field: 'health', direction: 'asc' });
    expect(model.data.computers[0]?.id).toBe(2);
  });

  // feliz
  it('downloads the report with the cut on screen', async () => {
    vi.mocked(computersApi.exportReport).mockResolvedValue({
      blob: new Blob(['x']),
      fileName: 'inventario.xlsx',
    });
    const model = await mountLoadedModel();
    model.actions.onCardToggle('critical');
    model.actions.onFeaturedChange('8');

    model.actions.onExportReport('xlsx');
    await waitFor(() => expect(model.state.exportingFormat).toBeNull());

    expect(computersApi.exportReport).toHaveBeenCalledWith(
      expect.objectContaining({ healthStatus: 'critical', departmentId: 8 }),
      'xlsx',
    );
    expect(triggerBrowserDownload).toHaveBeenCalledWith(expect.any(Blob), 'inventario.xlsx');
  });

  // triste
  it('shows the reason instead of a silently missing download', async () => {
    vi.mocked(computersApi.exportReport).mockRejectedValue(new ApiError(403, 'Sem permissão.'));
    const model = await mountLoadedModel();

    model.actions.onExportReport('pdf');

    await waitFor(() => expect(model.state.exportError).toBe('Sem permissão.'));
  });

  // triste
  it('hands the screen the reason the inventory did not load', async () => {
    vi.mocked(computersApi.list).mockRejectedValue(new ApiError(500, 'O servidor tropeçou.'));
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('O servidor tropeçou.'));
  });

  // triste
  it('separates an empty inventory from a cut that hid everything', async () => {
    vi.mocked(computersApi.list).mockResolvedValue(page([]));
    expect((await mountLoadedModel()).state.isEmpty).toBe(true);

    vi.mocked(computersApi.list).mockResolvedValue(page([computer()]));
    const filtered = await mountLoadedModel();
    filtered.actions.onIndicatorToggle('offline');
    flushSync();
    expect(filtered.state.isFilteredOut).toBe(true);
  });

  // triste
  it('says the list was cut, and then searches the longest term on the server too', async () => {
    vi.mocked(computersApi.list).mockResolvedValue(page([computer()], 500));
    const model = await mountLoadedModel();
    expect(model.state.isTruncated).toBe(true);

    model.actions.onSearchChange('recepcao balcao');
    flushSync();

    await waitFor(() =>
      expect(computersApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'recepcao' }),
      ),
    );
  });
});

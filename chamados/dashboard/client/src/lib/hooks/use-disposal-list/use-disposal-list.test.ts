import { type ComputerListItem } from '@template/shared/schemas/computer.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-disposal-list-harness.test.svelte';
import { type DisposalListModel } from './use-disposal-list.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

vi.mock('$lib/api/computers.api', () => ({
  computersApi: { list: vi.fn(), restore: vi.fn(), dispose: vi.fn() },
}));

const { computersApi } = await import('$lib/api/computers.api');
const { goto } = await import('$app/navigation');
const { page: routePage } = await import('$app/state');

const GB = 1024 ** 3;

function computer(over: Partial<ComputerListItem> = {}): ComputerListItem {
  return {
    ticketsThisMonth: 0,
    preventiveStatus: 'ok',
    lastPreventiveAt: '2026-10-01T12:00:00.000Z',
    activeAlerts: 0,
    activeAlertMetrics: [],
    id: 9,
    name: 'RECEPCAO-09',
    displayName: 'Recepção — micro antigo do balcão',
    responsibleId: 'person-bia-costa',
    responsibleName: 'Bia Costa',
    responsibleAvatarUrl: null,
    departmentId: null,
    departmentName: null,
    notes: null,
    kind: 'desktop',
    hardware: {
      os: null,
      platform: null,
      platformVersion: null,
      kernelVersion: null,
      arch: null,
      cpuModel: null,
      logicalCpus: null,
      physicalCpus: null,
      totalMemoryBytes: 4 * GB,
      macAddress: null,
      localIp: null,
      totalDiskBytes: null,
      freeDiskBytes: null,
      uptimeSeconds: null,
      bootTime: null,
    },
    healthScore: 88,
    healthStatus: 'attention',
    warnings: [],
    isOnline: false,
    lastSeenAt: null,
    agentVersion: null,
    isArchived: false,
    isBlocked: false,
    blockReason: null,
    disposedAt: '2026-08-09T12:00:00.000Z',
    disposalType: 'defect',
    disposalReason: 'Fonte queimada.',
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

function mountModel(): DisposalListModel {
  let model!: DisposalListModel;
  render(Harness, { props: { onReady: (ready: DisposalListModel) => (model = ready) } });

  return model;
}

async function mountLoadedModel(): Promise<DisposalListModel> {
  const model = mountModel();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

describe('useDisposalListModel', () => {
  beforeEach(() => {
    vi.mocked(computersApi.list).mockResolvedValue(page([computer()]));
    vi.mocked(computersApi.restore).mockResolvedValue(computer({ disposedAt: null }));
    vi.mocked(goto).mockClear();
  });

  // feliz
  /* Esta tela é a das descartadas: sem o recorte, ela mostraria o parque inteiro. */
  it('asks only for the machines that left', async () => {
    await mountLoadedModel();

    expect(computersApi.list).toHaveBeenCalledWith(expect.objectContaining({ onlyDisposed: true }));
  });

  it('filters by the kind of disposal on screen, from the card, without asking again', async () => {
    vi.mocked(computersApi.list).mockResolvedValue(
      page([computer(), computer({ id: 10, disposalType: 'scrap' })]),
    );
    const model = await mountLoadedModel();

    model.actions.onCardToggle('scrap');
    flushSync();

    expect(model.data.computers.map((row) => row.id)).toEqual([10]);
    expect(model.data.view.cardCounts).toMatchObject({ defect: 1, scrap: 1 });
    expect(computersApi.list).toHaveBeenCalledTimes(1);
  });

  it('also searches the server when the list came cut', async () => {
    vi.mocked(computersApi.list).mockResolvedValue(page([computer()], 500));
    const model = await mountLoadedModel();

    model.actions.onSearchChange('recepcao balcao');
    flushSync();

    await waitFor(() =>
      expect(computersApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'recepcao' }),
      ),
    );
  });

  it('opens the record of a machine that left', async () => {
    const model = await mountLoadedModel();

    model.actions.onOpenMachine(computer({ id: 42 }));

    expect(goto).toHaveBeenCalledWith('/infra/computers/42');
  });

  /* Devolver ao inventário é desfazer uma decisão: pergunta antes. */
  it('does not put a machine back until the question is answered', async () => {
    const model = await mountLoadedModel();

    model.actions.onAskRestore(computer());
    expect(computersApi.restore).not.toHaveBeenCalled();

    model.actions.onConfirmRestore();

    await waitFor(() => expect(computersApi.restore).toHaveBeenCalledWith(9));
  });

  // triste
  it('hands the screen the reason the list did not load', async () => {
    vi.mocked(computersApi.list).mockRejectedValue(new ApiError(500, 'O servidor tropeçou.'));

    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('O servidor tropeçou.'));
  });

  it('keeps the list on screen when the restore is refused', async () => {
    vi.mocked(computersApi.restore).mockRejectedValue(
      new ApiError(403, 'Seu perfil não permite alterar o cadastro.'),
    );

    const model = await mountLoadedModel();
    model.actions.onAskRestore(computer());
    model.actions.onConfirmRestore();

    await waitFor(() =>
      expect(model.state.actionError).toBe('Seu perfil não permite alterar o cadastro.'),
    );
    expect(model.data.computers).toHaveLength(1);
    expect(model.state.error).toBeNull();
  });

  it('does not call the list empty while it is still loading', () => {
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });
});

describe('useDisposalListModel — the filters, retry and the unanswered question', () => {
  // feliz
  it('searches, clears the filters and asks the server again', async () => {
    let model!: DisposalListModel;
    render(Harness, { props: { onReady: (ready: DisposalListModel) => (model = ready) } });
    await waitFor(() => expect(model.state.isLoading).toBe(false));

    model.actions.onSearchChange('recep');
    flushSync();
    expect(model.data.view.search).toBe('recep');
    model.actions.onClearAll();
    flushSync();
    expect(model.data.view.search).toBe('');

    vi.mocked(computersApi.list).mockClear();
    model.actions.onRetry();
    await waitFor(() => expect(computersApi.list).toHaveBeenCalled());
  });

  // triste
  it('drops the restore question when the person changes her mind', async () => {
    let model!: DisposalListModel;
    render(Harness, { props: { onReady: (ready: DisposalListModel) => (model = ready) } });
    await waitFor(() => expect(model.state.isLoading).toBe(false));

    model.actions.onAskRestore({ id: 9 } as never);
    expect(model.data.restoring).not.toBeNull();
    model.actions.onCancelRestore();
    expect(model.data.restoring).toBeNull();
  });
});

describe('registering a disposal', () => {
  beforeEach(() => {
    routePage.data = { user: { role: 'superadmin' } };
    vi.mocked(computersApi.dispose).mockReset().mockResolvedValue(computer());
    vi.mocked(computersApi.list).mockImplementation(async (query) =>
      page([computer(query.onlyDisposed ? {} : { disposedAt: null })]),
    );
  });

  // feliz
  it('offers active machines and registers the selected machine, type and reason', async () => {
    const model = await mountLoadedModel();
    model.actions.onRegister();
    await waitFor(() => expect(model.data.disposalOptions).toHaveLength(1));
    model.actions.onConfirmDisposal({ computerId: 9, type: 'scrap', reason: 'Sem conserto' });
    await waitFor(() =>
      expect(computersApi.dispose).toHaveBeenCalledWith(9, {
        type: 'scrap',
        reason: 'Sem conserto',
      }),
    );
    await waitFor(() => expect(model.state.isRegistering).toBe(false));
  });

  // triste
  it('does not open a write form for a person without permission', async () => {
    routePage.data = { user: { role: 'user', roles: { infra: 'user' } } };
    const model = await mountLoadedModel();
    model.actions.onRegister();
    model.actions.onConfirmDisposal({ computerId: 9, type: 'scrap', reason: 'Sem conserto' });
    expect(model.state.isRegistering).toBe(false);
    expect(computersApi.dispose).not.toHaveBeenCalled();
  });

  // triste
  it('keeps the form open with the server refusal', async () => {
    vi.mocked(computersApi.dispose).mockRejectedValue(
      new ApiError(403, 'Sem permissão para descartar.'),
    );
    const model = await mountLoadedModel();
    model.actions.onRegister();
    await waitFor(() => expect(model.data.disposalOptions).toHaveLength(1));
    model.actions.onConfirmDisposal({ computerId: 9, type: 'scrap', reason: 'Sem conserto' });
    await waitFor(() => expect(model.state.disposalError).toBe('Sem permissão para descartar.'));
    expect(model.state.isRegistering).toBe(true);
  });
});

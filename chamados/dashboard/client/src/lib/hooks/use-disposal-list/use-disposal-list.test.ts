import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-disposal-list-harness.test.svelte';
import { type DisposalListModel } from './use-disposal-list.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/disposals.api', () => ({
  disposalsApi: {
    list: vi.fn(),
    reasons: vi.fn(),
    createReason: vi.fn(),
    create: vi.fn(),
    updateManual: vi.fn(),
    revert: vi.fn(),
  },
}));
vi.mock('$lib/api/computers.api', () => ({ computersApi: { list: vi.fn() } }));
vi.mock('$lib/api/parts.api', () => ({
  partsApi: { list: vi.fn(), categories: vi.fn(), createCategory: vi.fn() },
}));
vi.mock('$lib/api/tickets.api', () => ({ ticketsApi: { list: vi.fn() } }));

const { disposalsApi } = await import('$lib/api/disposals.api');
const { computersApi } = await import('$lib/api/computers.api');
const { partsApi } = await import('$lib/api/parts.api');
const { ticketsApi } = await import('$lib/api/tickets.api');
const { goto } = await import('$app/navigation');
const { page: routePage } = await import('$app/state');

function entry(over: Partial<DisposalEntry> = {}): DisposalEntry {
  return {
    key: 'computer:9',
    origin: 'computer',
    recordId: 9,
    name: 'Recepção — micro antigo',
    code: 'RECEPCAO-09',
    category: 'desktop',
    quantity: 1,
    type: 'defect',
    reason: 'Fonte queimada.',
    department: 'Financeiro',
    responsibleId: 'person-bia',
    responsibleName: 'Bia Costa',
    computerKind: 'desktop',
    computerId: 9,
    computerLabel: 'Recepção — micro antigo',
    partId: null,
    partName: null,
    ticketId: null,
    ticketProtocol: null,
    canRevert: true,
    disposedAt: '2026-08-09T12:00:00.000Z',
    createdBy: 'suporte@empresa.com.br',
    ...over,
  };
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
    routePage.data = { user: { role: 'superadmin' } };
    vi.mocked(disposalsApi.list).mockResolvedValue([entry()]);
    vi.mocked(disposalsApi.reasons).mockResolvedValue([
      { value: 'Placa queimada', label: 'Placa queimada' },
    ]);
    vi.mocked(disposalsApi.createReason).mockResolvedValue({
      value: 'Obsolescência',
      label: 'Obsolescência',
    });
    vi.mocked(disposalsApi.create).mockReset().mockResolvedValue(entry());
    vi.mocked(disposalsApi.updateManual).mockReset().mockResolvedValue(entry());
    vi.mocked(disposalsApi.revert).mockReset().mockResolvedValue(undefined);
    vi.mocked(computersApi.list).mockResolvedValue({
      items: [{ id: 9, name: 'FIN-09', displayName: 'Micro 09', disposedAt: null, isArchived: false } as never],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(partsApi.list).mockResolvedValue({
      items: [{ id: 7, name: 'Monitor 24P', category: 'monitor', condition: 'new', balance: 5 } as never],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(partsApi.categories).mockResolvedValue([
      { value: 'monitor', label: 'Monitor' },
      { value: 'Monitor 24P', label: 'Monitor 24P' },
    ]);
    vi.mocked(partsApi.createCategory).mockResolvedValue({
      value: 'Fonte ATX',
      label: 'Fonte ATX',
    });
    vi.mocked(ticketsApi.list).mockResolvedValue({
      items: [{ id: 12, description: 'Troca de fonte' } as never],
      total: 1,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(goto).mockClear();
  });

  // feliz
  it('loads unified entries, filters by card and opens detail dialog on click', async () => {
    const partEntry = entry({
      key: 'part:4',
      origin: 'part',
      recordId: 4,
      type: 'Tela trincada',
      ticketId: 12,
      ticketProtocol: 'CH-0012',
    });
    vi.mocked(disposalsApi.list).mockResolvedValue([entry(), partEntry]);
    const model = await mountLoadedModel();

    model.actions.onCardToggle('origin-part');
    flushSync();
    expect(model.data.entries.map((row) => row.key)).toEqual(['part:4']);

    model.actions.onOpenEntry(partEntry);
    flushSync();
    expect(model.data.inspecting?.key).toBe('part:4');

    model.actions.onCloseDetail();
    flushSync();
    expect(model.data.inspecting).toBeNull();

    model.actions.onOpenComputer(42);
    expect(goto).toHaveBeenCalledWith('/infra/computers/42');

    model.actions.onOpenTicket(12);
    expect(goto).toHaveBeenCalledWith('/infra/tickets/12');
  });

  // feliz
  it('loads options and creates disposals from deposit parts or manual items', async () => {
    const model = await mountLoadedModel();

    model.actions.onRegister();
    await waitFor(() => expect(model.data.partOptions).toHaveLength(1));
    expect(model.data.ticketOptions[0]?.label).toContain('CH-0012');

    model.actions.onConfirmDisposal({
      origin: 'part',
      partId: 7,
      quantity: 2,
      type: 'defect',
      reason: 'Sem sinal de vídeo',
      ticketId: 12,
    });

    await waitFor(() =>
      expect(disposalsApi.create).toHaveBeenCalledWith({
        origin: 'part',
        partId: 7,
        quantity: 2,
        type: 'defect',
        reason: 'Sem sinal de vídeo',
        ticketId: 12,
      }),
    );
    await waitFor(() => expect(model.state.isRegistering).toBe(false));
  });

  // feliz
  it('asks before reverting an entry and calls revert with origin and recordId', async () => {
    const target = entry({ key: 'manual:11', origin: 'manual', recordId: 11 });
    const model = await mountLoadedModel();

    model.actions.onAskRestore(target);
    expect(disposalsApi.revert).not.toHaveBeenCalled();

    model.actions.onConfirmRestore();
    await waitFor(() => expect(disposalsApi.revert).toHaveBeenCalledWith('manual', 11));
  });

  // feliz
  it('opens editing for manual items and submits changes via updateManual', async () => {
    const manual = entry({ key: 'manual:11', origin: 'manual', recordId: 11, name: 'Fonte ATX' });
    const model = await mountLoadedModel();

    model.actions.onEdit(manual);
    expect(model.data.editing).toEqual(manual);

    model.actions.onUpdateManual(11, { name: 'Fonte 600W', reason: 'Revisada' });
    await waitFor(() =>
      expect(disposalsApi.updateManual).toHaveBeenCalledWith(11, {
        name: 'Fonte 600W',
        reason: 'Revisada',
      }),
    );
    await waitFor(() => expect(model.data.editing).toBeNull());
  });

  // triste
  it('surfaces load, create and revert errors without hiding the list', async () => {
    vi.mocked(disposalsApi.list).mockRejectedValueOnce(new ApiError(500, 'O servidor tropeçou.'));
    const failed = mountModel();
    await waitFor(() => expect(failed.state.error).toBe('O servidor tropeçou.'));

    vi.mocked(disposalsApi.revert).mockRejectedValueOnce(
      new ApiError(422, 'Reabra o chamado para desfazer.'),
    );
    const model = await mountLoadedModel();
    model.actions.onAskRestore(entry({ origin: 'part', recordId: 4 }));
    model.actions.onConfirmRestore();
    await waitFor(() => expect(model.state.actionError).toBe('Reabra o chamado para desfazer.'));
    expect(model.data.entries).toHaveLength(1);
  });

  // triste
  it('blocks opening the create modal for read-only users', async () => {
    routePage.data = { user: { role: 'user', roles: { infra: 'user' } } };
    const model = await mountLoadedModel();

    model.actions.onRegister();
    model.actions.onConfirmDisposal({
      origin: 'manual',
      name: 'Cabo',
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Rompido',
    });

    expect(model.state.isRegistering).toBe(false);
    expect(disposalsApi.create).not.toHaveBeenCalled();
  });
});
